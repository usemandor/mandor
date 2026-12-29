import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { DocNode } from '@mandor/schema';
import { afterEach, beforeEach } from 'vitest';

import { createWorkspace, docsDir, readDocTree, writeRepoTree } from '../../src/index.js';

export const WORKSPACE = 'eventos-de-pagos';

/** A repo with one workspace and no docs, made again for every test of the file that asks. */
export const repo = { root: '' };

export function freshWorkspace(): void {
    beforeEach(async () => {
        repo.root = await mkdtemp(join(tmpdir(), 'mandor-'));

        await writeRepoTree(repo.root, 'Mi repo');
        await createWorkspace(repo.root, {
            id: WORKSPACE,
            name: 'Eventos de pagos',
            kind: 'async',
        });
    });

    afterEach(async () => {
        await rm(repo.root, { recursive: true, maxRetries: 10, force: true });
    });
}

export async function write(path: string, text: string): Promise<void> {
    const file = join(docsDir(repo.root, WORKSPACE), path);

    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text, 'utf8');
}

export function titled(title: string): string {
    return `---\ntitle: ${title}\n---\n`;
}

export function read(path: string): Promise<string> {
    return readFile(join(docsDir(repo.root, WORKSPACE), path), 'utf8');
}

/** The tree as titles: a folder is a list headed by its name. */
function outline(nodes: readonly DocNode[]): unknown[] {
    return nodes.map((node) =>
        node.kind === 'folder' ? [node.title, ...outline(node.children)] : node.title,
    );
}

export async function tree(): Promise<unknown[]> {
    return outline(await readDocTree(repo.root, WORKSPACE));
}

/** Written by hand, so that nobody has ordered any of its levels. */
export async function twoDocsAndAFolder(): Promise<void> {
    await write('zeta.md', titled('Zeta'));
    await write('alfa.md', titled('Alfa'));
    await write('guias/folder.yaml', 'name: Guías\n');
    await write('guias/uno.md', titled('Uno'));
}
