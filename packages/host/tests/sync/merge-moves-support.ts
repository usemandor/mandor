import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { commitAll, fastForward, fetchRemote, pushBranch } from '@mandor/git';
import { listConflicts, moveCollectionNode, removeCollectionNode } from '@mandor/store-fs';
import { expect } from 'vitest';

import { mergeDivergence } from '../../src/sync/merge-divergence.js';
import { depsOf } from './merge-fixtures.js';
import { pending, type TwoMachines } from './two-machines.js';

export const TREE = 'workspaces/pagos/collections';

/** What a machine does to its copy before it commits. */
export type Side = (root: string) => Promise<unknown>;

export function moves(from: string, to: string, kind: 'folder' | 'item' = 'item'): Side {
    return (root) => moveCollectionNode(root, 'pagos', { from, to, kind });
}

export function removes(path: string): Side {
    return (root) => removeCollectionNode(root, 'pagos', path);
}

/** Writes files by their path under the collections. */
export function writes(files: Record<string, string>): Side {
    return async (root) => {
        for (const [path, text] of Object.entries(files)) {
            await writeFile(join(root, TREE, path), text, 'utf8');
        }
    };
}

export function both(...sides: Side[]): Side {
    return async (root) => {
        for (const side of sides) {
            await side(root);
        }
    };
}

/** Both machines change their copy, the other one sends first, and this one merges. */
export async function merged(machines: TwoMachines, mine: Side, theirs: Side): Promise<number> {
    await theirs(machines.theirs);
    await commitAll(machines.theirs, 'theirs');
    await pushBranch(machines.theirs, { url: machines.bare.url });
    await mine(machines.mine.root);
    await commitAll(machines.mine.root, 'mine');
    await fetchRemote(machines.mine.root, { url: machines.bare.url });

    return (await mergeDivergence(machines.mine, depsOf().deps)).records;
}

/** Every folder and file of the collections, each file with its text. */
async function treeOf(root: string): Promise<Record<string, string>> {
    const base = join(root, TREE);
    const entries = await readdir(base, { recursive: true, withFileTypes: true });
    const listed = await Promise.all(
        entries.map(async (entry) => {
            const path = join(entry.parentPath, entry.name);
            const name = path.slice(base.length + 1).replaceAll('\\', '/');

            return entry.isFile() ? [name, await readFile(path, 'utf8')] : [`${name}/`, ''];
        }),
    );

    return Object.fromEntries(listed) as Record<string, string>;
}

/** Sends what this machine holds, takes it on the other one and answers the tree both show. */
export async function shared({ mine, theirs, bare }: TwoMachines): Promise<Record<string, string>> {
    expect(await pending(mine.root)).toBe('');
    await pushBranch(mine.root, { url: bare.url });
    await fetchRemote(theirs, { url: bare.url });
    await fastForward(theirs);

    const tree = await treeOf(mine.root);

    expect(await treeOf(theirs)).toEqual(tree);

    return tree;
}

/** The files of the tree, without its folders. */
export function filesOf(tree: Record<string, string>): string[] {
    return Object.keys(tree)
        .filter((name) => !name.endsWith('/'))
        .sort();
}

/** The one question left, as the record keeps it. */
export async function question(root: string): Promise<unknown> {
    const { conflicts } = await listConflicts(root);

    return conflicts[0]?.record;
}
