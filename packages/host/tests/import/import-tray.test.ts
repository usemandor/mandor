import type { ImportRowsChanged } from '@mandor/ipc';
import { describe, expect, it, vi } from 'vitest';

import type { ArrivingDocument } from '../../src/import/arriving-documents.js';
import { createHeavyTurns } from '../../src/import/heavy-document.js';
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
        heavy: createHeavyTurns(),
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

        add(tray, { ...document('a'), problem: { code: 'too-big', limit: 1 } });

        expect(tray.rows()[0]).toMatchObject({
            state: 'unreadable',
            problem: { code: 'too-big', limit: 1 },
        });
        expect(answer).not.toHaveBeenCalled();
    });

    it('measures again a file that weighed too much, and not a text that never crossed', async () => {
        const tray = trayOf(readNamed);
        const problem = { code: 'too-big', limit: 1 } as const;
        const file = { path: 'a', absolute: 'a', bytes: 1, chosen: true };
        const ids = add(
            tray,
            { ...document('a'), source: { files: [file] }, problem },
            { ...document('b'), problem },
        );

        for (const id of ids) {
            tray.reread(id);
        }

        expect(tray.rows()).toMatchObject([
            { state: 'reading', problem: null },
            { state: 'unreadable', problem },
        ]);
        await vi.waitFor(() => {
            expect(statesOf(tray)).toEqual(['ready', 'unreadable']);
        });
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

    it('says a fault of a reader as a failure, and logs it without what it said', async () => {
        const tray = trayOf(() => {
            throw new TypeError('a secret of the document');
        });

        add(tray, document('a'));

        await vi.waitFor(() => {
            expect(tray.rows()[0]?.problem).toEqual({ code: 'failed', detail: 'TypeError' });
        });

        expect(logged.at(-1)).toContain('TypeError');
        expect(logged.at(-1)).not.toContain('a secret of the document');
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

    it('reads the heavy ones one at a time, and the rest without waiting for them', async () => {
        const reads = new Map<string, () => void>();
        const tray = trayOf(async (name) => {
            const { promise, resolve } = Promise.withResolvers<undefined>();

            reads.set(name, () => {
                resolve(undefined);
            });
            await promise;

            return readNamed(name);
        });
        const heavy = (name: string) => ({ ...document(name), bytes: 65 * 1024 * 1024 });

        add(tray, heavy('a'), heavy('b'), document('c'));
        await vi.waitFor(() => {
            expect([...reads.keys()]).toEqual(['c', 'a']);
        });

        reads.get('a')?.();
        await vi.waitFor(() => {
            expect([...reads.keys()]).toEqual(['c', 'a', 'b']);
        });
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

    it('takes out what was never started, and leaves what is in the queue', async () => {
        const tray = trayOf((name) =>
            name === 'b' ? { kind: 'unreadable', problem: { code: 'locked' } } : readNamed(name),
        );
        const names = ['a', 'b', 'waiting', 'running', 'done', 'failed'];
        const ids = add(tray, ...names.map((name) => document(name)));

        await vi.waitFor(() => {
            expect(statesOf(tray)).not.toContain('reading');
        });

        for (const [index, state] of (
            ['waiting', 'running', 'done', 'failed'] as const
        ).entries()) {
            tray.update(ids[index + 2] ?? '', { state });
        }

        tray.forgetUnstarted();

        expect(tray.rows().map((row) => row.name)).toEqual(names.slice(2));
    });

    it('lets go of a document once it is written', async () => {
        const answer = vi.fn(readNamed);
        const tray = trayOf(answer);
        const [id = ''] = add(tray, document('a'));

        await vi.waitFor(() => {
            expect(statesOf(tray)).toEqual(['ready']);
        });

        const entry = tray.entry(id) ?? expect.fail();

        tray.finish(id, null);
        tray.finish('gone', null);

        expect(entry).toMatchObject({
            source: { files: [] },
            row: { state: 'done', landed: null },
        });
        await tray.read(entry);
        expect(answer).toHaveBeenCalledTimes(2);
    });
});
