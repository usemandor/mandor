import { truncate, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHeavyTurns } from '../../src/import/heavy-document.js';
import { createImportTray, type ImportTray } from '../../src/import/import-tray.js';
import { registerImportTrayHandlers } from '../../src/import/import-tray.handlers.js';
import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { spyIpc, spyWindow, type IpcSpy } from '../../src/testing/handler-harness.js';
import { fixtureFormat } from '../interop/fixture-format.js';
import { copiedRepo } from '../support/copied-repo.js';
import { readNamed, stubReaders } from './support/stub-readers.js';

const repo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
});

const door = { scope: 'workspace' } as const;

let root: string;
let ipc: IpcSpy;
let tray: ImportTray;
let dispose: () => void;
let window: ReturnType<typeof spyWindow>;
const queue = { start: vi.fn(), stop: vi.fn(), retry: vi.fn(), close: vi.fn() };
/** What the dialog answers. */
let answer: readonly string[] | null | Promise<readonly string[]>;

beforeEach(async () => {
    root = await repo();
    ipc = spyIpc();
    window = spyWindow();
    answer = null;
    tray = createImportTray({
        formats: [fixtureFormat],
        stores: [],
        folderSettings: [],
        readers: stubReaders(readNamed),
        heavy: createHeavyTurns(),
        logger: { log: () => undefined, flush: () => Promise.resolve() },
    });
    dispose = registerImportTrayHandlers(ipc, {
        tray,
        queue,
        formats: [fixtureFormat],
        chooseDocument: async () => answer,
        target: window,
    });
    setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root });
});

afterEach(() => {
    dispose();
    setActiveOrigin(null);
});

describe('the channels of the list of documents', () => {
    it('adds what the dialog chose, and pushes its rows', async () => {
        await writeFile(join(root, 'a.json'), '{}', 'utf8');
        answer = [join(root, 'a.json')];

        await expect(ipc.call(CHANNELS.importAdd, { door, from: 'files' })).resolves.toEqual({
            ok: true,
            value: { added: 1 },
        });
        await vi.waitFor(() => {
            expect(window.sent.at(-1)?.[0]).toBe(CHANNELS.importRowsChanged);
        });
        await expect(ipc.call(CHANNELS.importRows)).resolves.toMatchObject({
            value: { rows: [{ file: 'a.json' }] },
        });
    });

    it('adds nothing when the dialog is closed', async () => {
        await expect(ipc.call(CHANNELS.importAdd, { door, from: 'folder' })).resolves.toEqual({
            ok: true,
            value: { added: null },
        });
    });

    it('adds what was dropped, and takes out what is forgotten', async () => {
        const from = [{ name: 'b.json', text: '{}' }];

        await ipc.call(CHANNELS.importAdd, { door, from });

        const [row] = tray.rows();

        await expect(ipc.call(CHANNELS.importForget, { ids: [row?.id] })).resolves.toMatchObject({
            ok: true,
        });
        expect(tray.rows()).toEqual([]);
    });

    it('stops listing what was chosen when the window lets go of it', async () => {
        const { promise, resolve: choose } = Promise.withResolvers<readonly string[]>();

        await writeFile(join(root, 'a.json'), '{}', 'utf8');
        await ipc.call(CHANNELS.importAdd, { door, from: [{ name: 'b.json', text: '{}' }] });
        answer = promise;

        const adding = ipc.call(CHANNELS.importAdd, { door, from: 'folder' });

        await ipc.call(CHANNELS.importForget, { ids: 'unstarted' });
        choose([root]);

        await expect(adding).resolves.toEqual({ ok: true, value: { added: null } });
        expect(tray.rows()).toEqual([]);
    });

    it('refuses a batch past the limit whole, before reading it', async () => {
        const paths = await Promise.all(
            [1, 2, 3, 4, 5].map(async (index) => {
                const path = join(root, `${String(index)}.json`);

                await writeFile(path, '');
                await truncate(path, 256 * 1024 * 1024);

                return path;
            }),
        );

        answer = paths;

        await expect(ipc.call(CHANNELS.importAdd, { door, from: 'files' })).resolves.toEqual({
            ok: true,
            value: { added: null, over: 1024 * 1024 * 1024 },
        });
        expect(tray.rows()).toEqual([]);
    });

    it('refuses a request that is not one, and an add with no origin open', async () => {
        await expect(ipc.call(CHANNELS.importAdd, { from: 'files' })).resolves.toMatchObject({
            error: { code: 'bad-request' },
        });
        await expect(ipc.call(CHANNELS.importForget, {})).resolves.toMatchObject({
            error: { code: 'bad-request' },
        });

        setActiveOrigin(null);

        await expect(ipc.call(CHANNELS.importAdd, { door, from: 'files' })).resolves.toMatchObject({
            ok: false,
        });
    });

    it('forgets what waits when its window goes', async () => {
        await ipc.call(CHANNELS.importAdd, { door, from: [{ name: 'b.json', text: '{}' }] });

        const { promise, resolve: choose } = Promise.withResolvers<readonly string[]>();

        answer = promise;

        const adding = ipc.call(CHANNELS.importAdd, { door, from: 'folder' });

        dispose();
        choose([root]);
        await adding;

        expect(tray.rows()).toEqual([]);
        expect(ipc.registered()).toEqual([]);
    });
});

describe('the channels that write the documents', () => {
    it('hand the queue what the window asks', async () => {
        const documents = [{ id: 'one', way: 'update' }];

        await ipc.call(CHANNELS.importStart, { documents });
        await ipc.call(CHANNELS.importStop);
        await ipc.call(CHANNELS.importRetry, { id: 'one' });

        expect(queue.start).toHaveBeenCalledWith(documents);
        expect(queue.stop).toHaveBeenCalledOnce();
        expect(queue.retry).toHaveBeenCalledWith('one');
    });

    it('refuse a request of another shape', async () => {
        await expect(
            ipc.call(CHANNELS.importStart, { documents: [{ id: 'one', way: 'over' }] }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'bad-request' } });
        await expect(ipc.call(CHANNELS.importRetry, {})).resolves.toMatchObject({ ok: false });
    });
});
