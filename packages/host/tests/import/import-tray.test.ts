import type { ImportRowsChanged } from '@mandor/ipc';
import { describe, expect, it, vi } from 'vitest';

import type { ArrivingDocument } from '../../src/import/arriving-documents.js';
import { ImportCancelledError } from '../../src/import/import-cancelled-error.js';
import { createImportTray, type ImportTray } from '../../src/import/import-tray.js';
import { fixtureFormat } from '../interop/fixture-format.js';
import { readNamed, stubReaders, type StubAnswer } from './support/stub-readers.js';

const ORIGIN = { id: 'local', root: 'nowhere' };
const DOOR = { scope: 'workspace' } as const;

const logged: string[] = [];

function trayOf(answer: StubAnswer): ImportTray {
    return createImportTray({
        formats: [fixtureFormat],
        stores: [],
        folderSettings: [],
        readers: stubReaders(answer),
        logger: {
            log: (_level, message) => logged.push(message),
            flush: () => Promise.resolve(),
        },
    });
}

function document(name: string, chosen = true): ArrivingDocument {
    return { file: name, chosen, source: { name, text: name }, bytes: name.length };
}

function add(tray: ImportTray, ...documents: ArrivingDocument[]): string[] {
    tray.add(documents, DOOR, ORIGIN);

    return tray.rows().map((row) => row.id);
}

function statesOf(tray: ImportTray): string[] {
    return tray.rows().map((row) => row.state);
}

/** A read that answers only when it is stopped, as a reader in the middle of a document. */
function untilStopped(_name: string, signal: AbortSignal): Promise<never> {
    return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
            reject(new ImportCancelledError());
        });
    });
}

describe('the list of documents', () => {
    it('lists a thousand at once and fills them with few pushes', async () => {
        const tray = trayOf(readNamed);
        const pushes: ImportRowsChanged[] = [];

        tray.subscribe((push) => pushes.push(push));
        add(tray, ...Array.from({ length: 1000 }, (_, index) => document(`${String(index)}.json`)));

        expect(tray.rows()).toHaveLength(1000);
        expect(statesOf(tray)).toContain('reading');

        await vi.waitFor(() => {
            expect(pushes.at(-1)?.rows.at(-1)?.state).toBe('ready');
        });

        expect(pushes.length).toBeLessThan(50);
        expect(tray.rows()[0]).toMatchObject({
            file: '0.json',
            name: '0.json',
            state: 'ready',
            format: 'Fixture',
            here: false,
        });
    });

    it('drops what is of nobody in a folder, and answers it when chosen by hand', async () => {
        const tray = trayOf(() => ({ kind: 'unknown' }));
        const gone: string[] = [];

        tray.subscribe((push) => gone.push(...push.gone));

        const [, inFolder] = add(tray, document('a', true), document('b', false));

        await vi.waitFor(() => {
            expect(gone).toEqual([inFolder]);
        });

        expect(tray.rows()).toMatchObject([{ state: 'unreadable', problem: { code: 'unknown' } }]);
    });

    it('does not read what is known to be refused', () => {
        const answer = vi.fn(readNamed);
        const tray = trayOf(answer);

        add(tray, { ...document('a'), problem: { code: 'too-big', megabytes: 300 } });

        expect(tray.rows()[0]).toMatchObject({
            state: 'unreadable',
            problem: { code: 'too-big', megabytes: 300 },
        });
        expect(answer).not.toHaveBeenCalled();
    });

    it('keeps the reason of one that cannot be read, and reads it again when asked', async () => {
        const answer = vi
            .fn<StubAnswer>()
            .mockReturnValueOnce({ kind: 'unreadable', problem: { code: 'locked' } })
            .mockReturnValue(readNamed('a'));
        const tray = trayOf(answer);
        const [id = ''] = add(tray, document('a'));

        await vi.waitFor(() => {
            expect(tray.rows()[0]?.problem).toEqual({ code: 'locked' });
        });

        tray.reread(id);
        tray.reread('gone');

        expect(tray.rows()[0]).toMatchObject({ state: 'reading', problem: null });

        await vi.waitFor(() => {
            expect(statesOf(tray)).toEqual(['ready']);
        });
    });

    it('says a fault of a reader as a failure, and logs it', async () => {
        const tray = trayOf(() => {
            throw new TypeError('broke');
        });

        add(tray, document('a'));

        await vi.waitFor(() => {
            expect(tray.rows()[0]?.problem).toEqual({ code: 'failed', detail: 'Error' });
        });

        expect(logged.at(-1)).toContain('broke');
    });

    it('answers from memory what it read, and reads again what it forgot', async () => {
        const answer = vi.fn(readNamed);
        const tray = trayOf(answer);
        const [id = ''] = add(tray, document('a'), { ...document('b'), bytes: 64 * 1024 * 1024 });

        await vi.waitFor(() => {
            expect(statesOf(tray)).toEqual(['ready', 'ready']);
        });

        const entry = tray.entry(id);

        expect(entry).toBeDefined();
        // The second filled the whole memory, so the first is read again.
        await tray.read(entry ?? expect.fail());
        expect(answer).toHaveBeenCalledTimes(3);
    });

    it('stops reading what is forgotten, and keeps what is being written', () => {
        const signals: AbortSignal[] = [];
        const tray = trayOf((name, signal) => {
            signals.push(signal);

            return untilStopped(name, signal);
        });
        const [first = '', second = ''] = add(tray, document('a'), document('b'), document('c'));

        tray.update(second, { state: 'running' });
        tray.forget([first, second, 'gone']);

        expect(tray.rows().map((row) => row.name)).toEqual(['b', 'c']);
        expect(signals.map((signal) => signal.aborted)).toEqual([true, false, false]);

        tray.forgetIdle();

        expect(tray.rows().map((row) => row.name)).toEqual(['b']);
    });
});
