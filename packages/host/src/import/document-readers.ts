import { MessageChannel, Worker, type MessagePort } from 'node:worker_threads';

import type { InteropScope } from '@mandor/interop-core';
import type { ImportProblem } from '@mandor/ipc';

import { ImportCancelledError } from './import-cancelled-error.js';
import { WORKER_LIMITS, type WorkerLimits } from './read-in-worker.js';
import type {
    DocumentRead,
    DocumentReadReply,
    DocumentReadRequest,
    DocumentSource,
} from './serve-document-reads.js';

export type DocumentReaders = {
    read: (
        source: DocumentSource,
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

type Reader = { worker: Worker; port: MessagePort };

type Pool = {
    script: string;
    limits: WorkerLimits;
    size: number;
    idle: Reader[];
    /** Every worker that has not been ended. */
    live: Set<Reader>;
    /** Documents a worker has in hand. */
    busy: number;
    waiting: (() => void)[];
    /** Ends every read, in turn or waiting for one. */
    closed: AbortController;
};

const OUT_OF_MEMORY = 'ERR_WORKER_OUT_OF_MEMORY';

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
        idle: [],
        live: new Set(),
        busy: 0,
        waiting: [],
        closed: new AbortController(),
    };

    return {
        read: async (source, scope, signal) => {
            const stopped = AbortSignal.any([signal, pool.closed.signal]);
            const { fault, ...read } = await readInTurn(pool, { source, scope }, stopped);

            if (fault !== undefined) {
                onFault(fault);
            }

            return read;
        },
        close: async () => {
            pool.closed.abort();
            await endAll([...pool.live]);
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
        void endAll(pool.idle.splice(0));
    }
}

async function endAll(readers: readonly Reader[]): Promise<void> {
    await Promise.all(
        readers.map(async ({ worker, port }) => {
            port.close();
            await worker.terminate();
        }),
    );
}

function start({ script, limits, live }: Pool): Reader {
    const { port1, port2 } = new MessageChannel();
    const worker = new Worker(script, {
        workerData: { documents: port2 },
        transferList: [port2],
        resourceLimits: { maxOldGenerationSizeMb: limits.memoryMb },
    });

    // Heard only while it reads: a thread that dies between two documents is found by the next.
    worker.on('error', () => undefined);

    const reader = { worker, port: port1 };

    live.add(reader);
    worker.once('exit', () => {
        live.delete(reader);
    });

    return reader;
}

async function readInTurn(
    pool: Pool,
    request: DocumentReadRequest,
    signal: AbortSignal,
): Promise<DocumentReadReply> {
    await turn(pool, signal);

    let reader: Reader | undefined;

    try {
        // It may have been stopped between being given its place and taking it.
        if (signal.aborted) {
            throw new ImportCancelledError();
        }

        reader = pool.idle.pop() ?? start(pool);

        const reply = await ask(reader, request, pool.limits, signal);

        pool.idle.push(reader);

        return reply;
    } catch (error) {
        void endAll(reader === undefined ? [] : [reader]);

        if (error instanceof ImportCancelledError) {
            throw error;
        }

        return { kind: 'unreadable', problem: problemOfReader(error) };
    } finally {
        giveBack(pool);
    }
}

/** Why a reader answered nothing: the clock, the memory, or a thread that stopped. */
function problemOfReader(error: unknown): ImportProblem {
    if (error instanceof Error && error.name === 'TimeoutError') {
        return { code: 'too-slow' };
    }

    if (error instanceof Error && 'code' in error && error.code === OUT_OF_MEMORY) {
        return { code: 'too-much-memory' };
    }

    return { code: 'failed', detail: 'the reader stopped' };
}

/** One document to one worker. The clock runs from here, never while it waits for its turn. */
async function ask(
    { worker, port }: Reader,
    request: DocumentReadRequest,
    limits: WorkerLimits,
    signal: AbortSignal,
): Promise<DocumentReadReply> {
    const { promise, resolve, reject } = Promise.withResolvers<DocumentReadReply>();
    const until = AbortSignal.any([signal, AbortSignal.timeout(limits.timeMs)]);

    function stopped(): void {
        reject(signal.aborted ? new ImportCancelledError() : until.reason);
    }

    function gone(): void {
        reject(new Error('the reader stopped'));
    }

    port.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', gone);
    until.addEventListener('abort', stopped, { once: true });

    try {
        port.postMessage(request);

        return await promise;
    } finally {
        until.removeEventListener('abort', stopped);
        port.off('message', resolve);
        worker.off('error', reject);
        worker.off('exit', gone);
    }
}
