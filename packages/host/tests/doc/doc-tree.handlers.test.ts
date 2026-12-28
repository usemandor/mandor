import { copyFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { initRepo } from '@mandor/git';
import { CHANNELS, type Channel, type Result } from '@mandor/ipc';
import { docsOfTree, type DocNode } from '@mandor/schema';
import { createWorkspace, docsDir, everyTurnOver, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { registerDocHandlers } from '../../src/doc/doc.handlers.js';
import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { spyIpc, type IpcSpy } from '../../src/testing/handler-harness.js';
import { copiedRepo } from '../support/copied-repo.js';

const WORKSPACE = { workspaceId: 'api-de-pagos' };
const GUIDES = { ...WORKSPACE, parent: '', id: 'guias', name: 'Guías' };

let ipc: IpcSpy;
let dispose: () => void;
let root: string;

const freshRepo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'api-de-pagos', name: 'API de pagos', kind: 'async' });
    await initRepo(root);
});

beforeEach(async () => {
    root = await freshRepo();
    ipc = spyIpc();
    dispose = registerDocHandlers(ipc);

    setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root });
});

afterEach(async () => {
    await everyTurnOver();
    dispose();
    setActiveOrigin(null);

    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function call(channel: Channel, payload: object): Promise<Result<unknown>> {
    return ipc.call(channel, { ...WORKSPACE, ...payload }) as Promise<Result<unknown>>;
}

async function tree(): Promise<DocNode[]> {
    const listed = (await call(CHANNELS.docList, {})) as Result<DocNode[]>;

    return listed.ok ? listed.value : [];
}

/** The tree as the paths in reading order, folders with a slash at the end. */
function pathsOf(nodes: DocNode[]): string[] {
    return nodes.flatMap((node) =>
        node.kind === 'folder' ? [`${node.path}/`, ...pathsOf(node.children)] : [node.path],
    );
}

async function doc(name: string, title: string, folder = ''): Promise<void> {
    await call(CHANNELS.docCreate, { name, title, folder });
}

describe('the folders of the docs from the renderer', () => {
    beforeEach(async () => {
        await call(CHANNELS.docCreateFolder, GUIDES);
        await doc('uso.md', 'Uso', 'guias');
        await doc('alta.md', 'Alta');
    });

    it('makes a folder and a doc inside it, and lists them nested', async () => {
        const nodes = await tree();

        expect(pathsOf(nodes)).toEqual(['alta.md', 'guias/', 'guias/uso.md']);
        expect(docsOfTree(nodes)).toContainEqual({
            name: 'uso.md',
            title: 'Uso',
            folder: ['Guías'],
        });
    });

    it('renames a folder, which keeps its path', async () => {
        await call(CHANNELS.docRenameFolder, { folder: 'guias', name: 'Manual' });

        expect(await tree()).toContainEqual(
            expect.objectContaining({ kind: 'folder', path: 'guias', title: 'Manual' }),
        );
    });

    it('moves a doc above a sibling and the folder keeps what it holds', async () => {
        await call(CHANNELS.docMove, { from: 'alta.md', parent: 'guias', before: 'uso.md' });

        expect(pathsOf(await tree())).toEqual(['guias/', 'guias/alta.md', 'guias/uso.md']);
    });

    it('orders a level by hand', async () => {
        await call(CHANNELS.docMove, { from: 'guias', parent: '', before: 'alta.md' });

        expect(pathsOf(await tree())).toEqual(['guias/', 'guias/uso.md', 'alta.md']);
    });

    it('deletes a folder with what it holds', async () => {
        await call(CHANNELS.docDeleteFolder, { folder: 'guias' });

        expect(pathsOf(await tree())).toEqual(['alta.md']);
    });

    /** The editor writes a moment after the typing: the doc may have been moved in between. */
    it('writes a doc where it is once the move ahead of it has landed', async () => {
        const moved = call(CHANNELS.docMove, { from: 'alta.md', parent: 'guias', before: null });
        const written = call(CHANNELS.docWrite, { name: 'alta.md', text: 'Texto' });

        await Promise.all([moved, written]);
        await everyTurnOver();

        const top = await readdir(docsDir(root, WORKSPACE.workspaceId));

        expect(top).not.toContain('alta.md');
        await expect(call(CHANNELS.docRead, { name: 'alta.md' })).resolves.toEqual({
            ok: true,
            value: 'Texto',
        });
    });
});

describe('a file name two folders hold, deleted from the renderer', () => {
    it('deletes the file of the folder told, commits it and leaves the other', async () => {
        await call(CHANNELS.docCreateFolder, GUIDES);
        await doc('uso.md', 'Uso', 'guias');
        await copyFile(
            join(docsDir(root, 'api-de-pagos'), 'guias', 'uso.md'),
            join(docsDir(root, 'api-de-pagos'), 'uso.md'),
        );

        const deleted = await call(CHANNELS.docDelete, { name: 'uso.md', folder: 'guias' });

        expect(deleted.ok).toBe(true);
        expect(await readdir(join(docsDir(root, 'api-de-pagos'), 'guias'))).toEqual([
            'folder.yaml',
        ]);
        expect(pathsOf(await tree())).toEqual(['guias/', 'uso.md']);
    });
});
