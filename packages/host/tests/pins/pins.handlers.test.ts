import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { commitAll, initRepo } from '@mandor/git';
import { CHANNELS, type Pins, type Result } from '@mandor/ipc';
import {
    createCollection,
    createDoc,
    createDocFolder,
    createModel,
    createWorkspace,
    deleteDocFolder,
    deleteComponent,
    moveDocNode,
    pinsFile,
    removeCollectionNode,
    renameFolder,
    retitleDoc,
    writeRepoTree,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { registerPinsHandlers } from '../../src/pins/pins.handlers.js';
import { spyIpc, type IpcSpy } from '../../src/testing/handler-harness.js';
import { copiedRepo } from '../support/copied-repo.js';
import { dirtyFiles, lastFiles } from '../support/repo-history.js';

let dispose: () => void;
let ipc: IpcSpy;
let root: string;

const freshRepo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'ws', name: 'Uno', kind: 'async' });
    await createCollection(root, 'ws', { id: 'pagos', name: 'Pagos' });
    await createDocFolder(root, 'ws', '', { id: 'guias', name: 'Guias' });
    await createDocFolder(root, 'ws', '', { id: 'otras', name: 'Otras' });
    await createDoc(root, 'ws', { name: 'Notas.md', title: 'Notas', folder: 'guias' });
    await createModel(root, 'ws', { name: 'Order' });
    await initRepo(root);
});

beforeEach(async () => {
    root = await freshRepo();
    setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root });
    ipc = spyIpc();
    dispose = registerPinsHandlers(ipc);
});

afterEach(async () => {
    dispose();
    setActiveOrigin(null);
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function load(): Promise<Result<Pins>> {
    return ipc.call(CHANNELS.pinsLoad, { workspaceId: 'ws' }) as Promise<Result<Pins>>;
}

function pin(area: string, key: string, pinned = true): Promise<unknown> {
    return ipc.call(CHANNELS.pinSet, { workspaceId: 'ws', area, key, pinned });
}

async function pinned(): Promise<Pins> {
    const answer = await load();

    if (!answer.ok) {
        throw new Error('the pins were not read');
    }

    return answer.value;
}

async function pinAll(): Promise<void> {
    await Promise.all([pin('collections', 'pagos'), pin('docs', 'guias'), pin('docs', 'Notas.md')]);
}

const ALL = { collections: ['pagos'], docs: ['guias', 'Notas.md'], models: [] };
const NONE = { collections: [], docs: [], models: [] };

describe('the pins handlers', () => {
    it('saves every pin of a gesture and reads them back', async () => {
        await pinAll();

        await expect(pinned()).resolves.toEqual(ALL);
    });

    it('lets one go and keeps the rest', async () => {
        await pinAll();

        await pin('docs', 'guias', false);

        await expect(pinned()).resolves.toEqual({ ...ALL, docs: ['Notas.md'] });
    });

    it('keeps the pins through a rename', async () => {
        await pinAll();

        await renameFolder(root, 'ws', 'pagos', 'Cobros');
        await retitleDoc(root, 'ws', 'Notas.md', 'Apuntes');

        await expect(pinned()).resolves.toEqual(ALL);
    });

    it('keeps the pin of a model until it is deleted', async () => {
        await pin('models', 'Order.model.yaml');

        await expect(pinned()).resolves.toEqual({ ...NONE, models: ['Order.model.yaml'] });

        await deleteComponent(root, 'ws', { kind: 'model', name: 'Order' });

        await expect(pinned()).resolves.toEqual(NONE);
    });

    it('keeps the pins through a move', async () => {
        await pinAll();

        await moveDocNode(root, 'ws', { from: 'guias/Notas.md', parent: 'otras', before: null });
        await moveDocNode(root, 'ws', { from: 'guias', parent: 'otras', before: null });

        await expect(pinned()).resolves.toEqual(ALL);
    });

    it('forgets what was deleted here, with all it held', async () => {
        await pinAll();

        await removeCollectionNode(root, 'ws', 'pagos');
        await deleteDocFolder(root, 'ws', 'guias');

        await expect(pinned()).resolves.toEqual(NONE);
        await expect(readFile(pinsFile(root, 'ws'), 'utf8')).resolves.not.toContain('guias');
    });

    it('says nothing of what another machine deleted', async () => {
        await pinAll();

        await rm(join(root, 'workspaces', 'ws', 'docs', 'guias', 'Notas.md'));

        await expect(pinned()).resolves.toEqual({ ...ALL, docs: ['guias'] });
    });

    it('reads a broken file as nothing pinned, and pins over it', async () => {
        await mkdir(dirname(pinsFile(root, 'ws')), { recursive: true });
        await writeFile(pinsFile(root, 'ws'), 'collections: [pagos\n', 'utf8');

        await expect(pinned()).resolves.toEqual(NONE);

        await pin('collections', 'pagos');

        await expect(pinned()).resolves.toEqual({ ...ALL, docs: [] });
    });

    it('drops the entries of a hand-edited file that name nothing', async () => {
        await mkdir(dirname(pinsFile(root, 'ws')), { recursive: true });
        await writeFile(pinsFile(root, 'ws'), 'collections: [pagos, ../x, 3]\ndocs: nope\n');

        await expect(pinned()).resolves.toEqual({ ...ALL, docs: [] });
    });

    it('says when the disk refuses, to read and to write', async () => {
        await mkdir(pinsFile(root, 'ws'), { recursive: true });

        await expect(load()).resolves.toMatchObject({ ok: false, error: { code: 'fs-read' } });
        await expect(pin('docs', 'guias')).resolves.toMatchObject({
            ok: false,
            error: { code: 'fs-write' },
        });
    });

    it('is never part of a commit', async () => {
        await pinAll();

        await expect(dirtyFiles(root)).resolves.toEqual([]);

        await renameFolder(root, 'ws', 'pagos', 'Cobros');
        await commitAll(root, 'rename collection');

        const files = await lastFiles(root);

        expect(files.filter((file) => file.includes('.mandor'))).toEqual([]);
        expect(files).not.toEqual([]);
    });

    it('refuses what is not one of its requests, and takes its handlers down', async () => {
        await expect(pin('tabs', 'x')).resolves.toMatchObject({
            ok: false,
            error: { code: 'bad-request' },
        });
        setActiveOrigin(null);
        await expect(load()).resolves.toMatchObject({ ok: false, error: { code: 'bad-request' } });

        dispose();

        expect(ipc.registered()).toEqual([]);
    });
});
