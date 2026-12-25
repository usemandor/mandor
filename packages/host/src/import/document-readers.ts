import type { InteropScope } from '@mandor/interop-core';
import type { ImportProblem } from '@mandor/ipc';

import { startDocumentReader, type DocumentAsked, type DocumentReader } from './document-reader.js';
import { memoryToRead } from './heavy-document.js';
import { ImportCancelledError } from './import-cancelled-error.js';
import type { DocumentRead, DocumentReadReply, DocumentSource } from './serve-document-reads.js';

/** How long a read may take, and how much memory a thread that reads any document may hold. */
export type WorkerLimits = { timeMs: number; memoryMb: number };

export type DocumentReaders = {
    read: (
        document: { source: DocumentSource; bytes: number },
        scope: InteropScope,
        signal: AbortSignal,
    ) => Promise<DocumentRead>;
    close: () => Promise<void>;
};

export type DocumentReaderOptions = {
    limits?: WorkerLimits;
    /** How many documents are read at once. */
    size?: number;
    /** Where a fault nobody expected goes: the stack of it, without its message. */
    onFault?: (fault: string) => void;
};

type Pool = {
    script: string;
    limits: WorkerLimits;
    size: number;
    /** The ones with nothing to read; one that ends on its own leaves. */
    idle: Set<DocumentReader>;
    /** Every worker that has not been ended. */
    live: Set<DocumentReader>;
    /** Documents a worker has in hand. */
    busy: number;
    waiting: (() => void)[];
    /** Ends every read, in turn or waiting for one. */
    closed: AbortController;
};

/** A document as the pool reads it, with the memory its thread has to have. */
type Asked = DocumentAsked & { memoryMb: number };

const OUT_OF_MEMORY = 'ERR_WORKER_OUT_OF_MEMORY';

/**
 * Generous for a real document: the largest public specifications read in a few seconds and a
 * few hundred megabytes. What passes them is a document built to hang or swell its parser.
 */
export const WORKER_LIMITS: WorkerLimits = { timeMs: 60_000, memoryMb: 1024 };

/**
 * A few workers that read one document after another, so a folder of them does not start a
 * thread each. A document that hangs, swells or kills its thread gets its reason, and another
 * worker takes the place; the ones that wait never notice.
 */
export function createDocumentReaders(
    script: string,
    { limits = WORKER_LIMITS, size = 3, onFault = () => undefined }: DocumentReaderOptions = {},
): DocumentReaders {
    const pool: Pool = {
        script,
        limits,
        size,
        idle: new Set(),
        live: new Set(),
        busy: 0,
        waiting: [],
        closed: new AbortController(),
    };

    return {
        read: async ({ source, bytes }, scope, signal) => {
            const { fault, ...read } = await readInTurn(pool, {
                request: { source, scope },
                signal: AbortSignal.any([signal, pool.closed.signal]),
                timeMs: limits.timeMs,
                memoryMb: memoryToRead(bytes, limits.memoryMb),
            });

            if (fault !== undefined) {
                onFault(fault);
            }

            return read;
        },
        close: async () => {
            pool.closed.abort();
            await endAll(pool.live);
        },
    };
}

/** Resolves when there is a worker to take, and rejects a wait that was stopped. */
function turn(pool: Pool, signal: AbortSignal): Promise<void> {
    if (signal.aborted) {
        return Promise.reject(new ImportCancelledError());
    }

    if (pool.busy < pool.size) {
        pool.busy += 1;

        return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
        const settled = new AbortController();

        function take(): void {
            settled.abort();
            resolve();
        }

        pool.waiting.push(take);
        signal.addEventListener(
            'abort',
            () => {
                pool.waiting.splice(pool.waiting.indexOf(take), 1);
                reject(new ImportCancelledError());
            },
            { once: true, signal: settled.signal },
        );
    });
}

/** The place goes to the next in line; with nobody left to read, the workers are ended. */
function giveBack(pool: Pool): void {
    const next = pool.waiting.shift();

    if (next !== undefined) {
        next();

        return;
    }

    pool.busy -= 1;

    if (pool.busy === 0) {
        void endIdle(pool);
    }
}

function takeIdle({ idle }: Pool): DocumentReader | undefined {
    const [reader] = idle;

    if (reader !== undefined) {
        idle.delete(reader);
    }

    return reader;
}

async function endAll(readers: Iterable<DocumentReader>): Promise<void> {
    await Promise.all([...readers].map((reader) => reader.end()));
}

function endIdle({ idle }: Pool): Promise<void> {
    const readers = [...idle];

    idle.clear();

    return endAll(readers);
}

function start({ script, idle, live }: Pool, memoryMb: number): DocumentReader {
    const reader = startDocumentReader(script, memoryMb, () => {
        live.delete(reader);
        idle.delete(reader);
    });

    live.add(reader);

    return reader;
}

async function readInTurn(pool: Pool, asked: Asked): Promise<DocumentReadReply> {
    await turn(pool, asked.signal);

    try {
        // It may have been stopped between being given its place and taking it.
        if (asked.signal.aborted) {
            throw new ImportCancelledError();
        }

        return await readBy(pool, asked);
    } catch (error) {
        if (error instanceof ImportCancelledError) {
            throw error;
        }

        return { kind: 'unreadable', problem: problemOfReader(error) };
    } finally {
        giveBack(pool);
    }
}

/**
 * What ends a thread that had read others may be what they left in it, so the document is read
 * once more by a thread of its own before it is blamed.
 */
async function readBy(pool: Pool, asked: Asked): Promise<DocumentReadReply> {
    if (asked.memoryMb > pool.limits.memoryMb) {
        return answerAlone(pool, asked);
    }

    const used = takeIdle(pool);

    if (used === undefined) {
        return answerOf(pool, start(pool, asked.memoryMb), asked);
    }

    try {
        return await answerOf(pool, used, asked);
    } catch (error) {
        if (asked.signal.aborted || isLate(error)) {
            throw error;
        }

        return answerOf(pool, start(pool, asked.memoryMb), asked);
    }
}

/**
 * What needs more memory than a thread of the pool has gets one of its own, for it alone. The
 * threads that wait still hold what they read, so they end first and leave the room to it.
 */
async function answerAlone(pool: Pool, asked: Asked): Promise<DocumentReadReply> {
    await endIdle(pool);

    const reader = start(pool, asked.memoryMb);

    try {
        return await reader.ask(asked);
    } finally {
        void reader.end();
    }
}

/** One that answered waits for the next document; one that did not is ended. */
async function answerOf(
    pool: Pool,
    reader: DocumentReader,
    asked: Asked,
): Promise<DocumentReadReply> {
    try {
        const reply = await reader.ask(asked);

        // One whose end was heard before its answer waits for no other document.
        if (pool.live.has(reader)) {
            pool.idle.add(reader);
        }

        return reply;
    } catch (error) {
        void reader.end();

        throw error;
    }
}

function isLate(error: unknown): boolean {
    return error instanceof Error && error.name === 'TimeoutError';
}

/** Why a reader answered nothing: the clock, the memory, or a thread that stopped. */
function problemOfReader(error: unknown): ImportProblem {
    if (isLate(error)) {
        return { code: 'too-slow' };
    }

    if (error instanceof Error && 'code' in error && error.code === OUT_OF_MEMORY) {
        return { code: 'too-much-memory' };
    }

    return { code: 'failed', detail: 'the reader stopped' };
}
