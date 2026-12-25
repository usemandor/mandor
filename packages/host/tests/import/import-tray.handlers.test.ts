import { truncate, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
/** What the dialog answers. */
let answer: readonly string[] | null;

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
        logger: { log: () => undefined, flush: () => Promise.resolve() },
    });
    dispose = registerImportTrayHandlers(ipc, {
        tray,
        formats: [fixtureFormat],
        chooseDocument: () => Promise.resolve(answer),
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

        await expect(ipc.call(CHANNELS.importAdd, { door, from: 'files' })).resolves.toMatchObject({
            ok: false,
            error: { code: 'import-too-large' },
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

        dispose();

        expect(tray.rows()).toEqual([]);
        expect(ipc.registered()).toEqual([]);
    });
});
