import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { DocNode } from '@mandor/schema';
import { afterEach, beforeEach } from 'vitest';

import {
    createDoc,
    createDocFolder,
    createWorkspace,
    docsDir,
    readDocTree,
    writeRepoTree,
} from '../../src/index.js';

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

export async function twoDocsAndAFolder(): Promise<void> {
    await createDoc(repo.root, WORKSPACE, { name: 'zeta.md', title: 'Zeta' });
    await createDoc(repo.root, WORKSPACE, { name: 'alfa.md', title: 'Alfa' });
    await createDocFolder(repo.root, WORKSPACE, '', { id: 'guias', name: 'Guías' });
    await createDoc(repo.root, WORKSPACE, { name: 'uno.md', title: 'Uno', folder: 'guias' });
}
