import { fileURLToPath } from 'node:url';
import type { Worker } from 'node:worker_threads';

import { MIB_BYTES } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createDocumentReaders, type DocumentReaders } from '../../src/import/document-readers.js';
import { ImportCancelledError } from '../../src/import/import-cancelled-error.js';
import type { DocumentRead } from '../../src/import/serve-document-reads.js';
import { limitsInForce, setLimitsInForce } from '../../src/limits/limits-in-force.js';
import { holdMain } from '../support/hold-main.js';

const SCRIPT = fileURLToPath(new URL('./fixtures/scripted-document-worker.mjs', import.meta.url));

/** Little enough for a document of a test to go past it. */
const MEMORY_MB = 32;

const NEVER = new AbortController().signal;

function readers(size = 3, onFault?: (fault: string) => void): DocumentReaders {
    return createDocumentReaders(SCRIPT, {
        memoryMb: MEMORY_MB,
        size,
        ...(onFault && { onFault }),
    });
}

function read(of: DocumentReaders, name: string, signal = NEVER): Promise<DocumentRead> {
    return of.read({ source: { name, text: '' }, bytes: 0 }, 'workspace', signal);
}

function threadOf(answer: DocumentRead): string {
    return answer.kind === 'read' ? answer.read.name : answer.kind;
}

function readFor(seconds: number): void {
    setLimitsInForce({ ...limitsInForce(), importReadSeconds: seconds });
}

// Short enough for a test to wait it out; long enough for a worker to start and answer.
beforeEach(() => {
    readFor(3);
});

afterEach(() => {
    setLimitsInForce(null);
});

describe('the workers that read documents', () => {
    it('reads ten others with three threads while one hangs its reader', async () => {
        const pool = readers();
        const names = ['a', 'b', 'c', 'hangs', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
        const answers = await Promise.all(names.map((name) => read(pool, name)));
        const threads = answers.filter(({ kind }) => kind === 'read').map(threadOf);

        expect(answers[3]).toEqual({ kind: 'unreadable', problem: { code: 'too-slow' } });
        expect(threads).toHaveLength(10);
        expect(new Set(threads).size).toBeLessThanOrEqual(3);

        await pool.close();
    });

    it('gives the place of a worker that stopped to another', async () => {
        const pool = readers(1);
        const answers = await Promise.all(
            ['quits', 'throws', 'after'].map((name) => read(pool, name)),
        );
        const stopped = {
            kind: 'unreadable',
            problem: { code: 'failed', detail: 'the reader stopped' },
        };

        expect(answers.slice(0, 2)).toEqual([stopped, stopped]);
        expect(answers[2]?.kind).toBe('read');
    });

    it('does not blame a document for the end of a thread that had read others', async () => {
        const pool = readers(1);
        const names = ['leaves', 'a', 'breaks later', 'b'];
        const answers = await Promise.all(names.map((name) => read(pool, name)));

        expect(answers.map(({ kind }) => kind)).toEqual(['read', 'read', 'read', 'read']);
    });

    /** A thread that is gone answers nobody: the next document would wait for it until the clock. */
    it('gives no document to a thread whose end was heard before its answer', async () => {
        const pool = readers(1);
        const answers = Promise.all([read(pool, 'leaves'), read(pool, 'next')]);

        // The first thread starts once its document has its turn.
        await new Promise((resolve) => process.once('worker', resolve));
        holdMain();

        await expect(answers).resolves.toMatchObject([
            { kind: 'read', format: 'leaves' },
            { kind: 'read', format: 'next' },
        ]);
    });

    it('gives no document to a thread that ended while it waited', async () => {
        const pool = readers(2);
        const { promise: ended, resolve: end } = Promise.withResolvers<undefined>();

        // The first thread to start is the one of the first document asked for.
        process.once('worker', (worker: Worker) => {
            worker.once('exit', () => {
                end(undefined);
            });
        });

        const leaving = read(pool, 'leaves');
        const running = expect(read(pool, 'hangs')).rejects.toBeInstanceOf(ImportCancelledError);

        await leaving;
        await ended;

        await expect(read(pool, 'after')).resolves.toMatchObject({ kind: 'read' });

        await pool.close();
        await running;
    });

    it('says a document that swells past the memory of a worker', async () => {
        readFor(120);

        const pool = readers();

        await expect(read(pool, 'swells')).resolves.toEqual({
            kind: 'unreadable',
            problem: { code: 'too-much-memory' },
        });
    }, 120_000);

    it('reads a heavy document alone, in a thread with memory for its weight', async () => {
        const pool = readers(1);
        const heavy = { source: { name: 'ceiling', text: '' }, bytes: 40 * 1024 * 1024 };
        const [before, alone, after, last] = await Promise.all([
            read(pool, 'a'),
            pool.read(heavy, 'workspace', NEVER),
            read(pool, 'b'),
            read(pool, 'c'),
        ]);

        expect(Number(threadOf(alone))).toBeGreaterThanOrEqual(200);
        // The one that waited gave its memory back, and the next is not read by either.
        expect(threadOf(after)).not.toBe(threadOf(before));
        expect(threadOf(last)).toBe(threadOf(after));
    });

    it('fails the document of a reader that does not start', async () => {
        const pool = createDocumentReaders(`${SCRIPT}.gone`);

        await expect(read(pool, 'a')).resolves.toMatchObject({ problem: { code: 'failed' } });
    });

    it('ends its workers once there is nothing left to read', async () => {
        const pool = readers();
        const first = threadOf(await read(pool, 'a'));

        expect(threadOf(await read(pool, 'b'))).not.toBe(first);
    });

    it('stops one that reads and one that waits, and reads the rest', async () => {
        const pool = readers(1);
        const stop = new AbortController();
        const running = read(pool, 'hangs', stop.signal);
        const waiting = read(pool, 'a', stop.signal);
        const next = read(pool, 'b');
        const refused = read(pool, 'c', AbortSignal.abort());

        await expect(refused).rejects.toBeInstanceOf(ImportCancelledError);

        stop.abort();

        await expect(running).rejects.toBeInstanceOf(ImportCancelledError);
        await expect(waiting).rejects.toBeInstanceOf(ImportCancelledError);
        await expect(next).resolves.toMatchObject({ kind: 'read', format: 'b' });
    });

    it('stops every read once it is closed', async () => {
        const pool = readers(1);
        const running = expect(read(pool, 'hangs')).rejects.toBeInstanceOf(ImportCancelledError);
        const waiting = expect(read(pool, 'a')).rejects.toBeInstanceOf(ImportCancelledError);

        await pool.close();
        await running;
        await waiting;
        await expect(read(pool, 'b')).rejects.toBeInstanceOf(ImportCancelledError);
    });

    it('hands the fault of a read to the log, and not to whoever asked', async () => {
        const faults: string[] = [];
        const pool = readers(3, (fault) => faults.push(fault));

        await expect(read(pool, 'faulty')).resolves.toEqual({
            kind: 'unreadable',
            problem: { code: 'failed', detail: 'TypeError' },
        });
        expect(faults).toEqual(['TypeError\n    at parse']);
    });

    it('gives a document a gigabyte, and the weight and the time chosen in the settings', async () => {
        const pool = createDocumentReaders(SCRIPT);

        setLimitsInForce({ ...limitsInForce(), importFileMb: 500 });

        const [ceiling, limits] = await Promise.all([read(pool, 'ceiling'), read(pool, 'limits')]);

        expect(Number(threadOf(ceiling))).toBeGreaterThanOrEqual(1024);
        expect(threadOf(limits)).toBe(
            JSON.stringify({ fileBytes: 500 * MIB_BYTES, totalBytes: 1024 * MIB_BYTES }),
        );

        readFor(1);

        await expect(read(pool, 'hangs')).resolves.toEqual({
            kind: 'unreadable',
            problem: { code: 'too-slow' },
        });
    });
});
