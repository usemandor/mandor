import {
    MessageChannel,
    receiveMessageOnPort,
    Worker,
    type MessagePort,
} from 'node:worker_threads';

import { ImportCancelledError } from './import-cancelled-error.js';
import type { DocumentReadReply, DocumentReadRequest } from './serve-document-reads.js';

/** How long a read may take and how much memory it may hold before main ends it. */
export type WorkerLimits = { timeMs: number; memoryMb: number };

/** One thread that reads a document after another. */
export type DocumentReader = {
    ask: (request: DocumentReadRequest, signal: AbortSignal) => Promise<DocumentReadReply>;
    end: () => Promise<void>;
};

/** Starts the thread; `onEnd` hears that it is gone, whoever ended it. */
export function startDocumentReader(
    script: string,
    limits: WorkerLimits,
    onEnd: () => void,
): DocumentReader {
    const { port1: port, port2 } = new MessageChannel();
    const worker = new Worker(script, {
        workerData: { documents: port2 },
        transferList: [port2],
        resourceLimits: { maxOldGenerationSizeMb: limits.memoryMb },
    });

    // Heard by whoever reads with it: between two documents there is nobody to tell.
    worker.on('error', () => undefined);
    worker.once('exit', onEnd);

    return {
        ask: (request, signal) => ask({ worker, port }, request, limits, signal),
        end: async () => {
            port.close();
            await worker.terminate();
        },
    };
}

/** One document to one thread. The clock runs from here, never while it waits for its turn. */
async function ask(
    { worker, port }: { worker: Worker; port: MessagePort },
    request: DocumentReadRequest,
    limits: WorkerLimits,
    signal: AbortSignal,
): Promise<DocumentReadReply> {
    const { promise, resolve, reject } = Promise.withResolvers<DocumentReadReply>();
    const until = AbortSignal.any([signal, AbortSignal.timeout(limits.timeMs)]);

    function stopped(): void {
        reject(signal.aborted ? new ImportCancelledError() : until.reason);
    }

    /** With main busy, Node tells the end of a thread before the answer it left in the port. */
    function ended(reason: unknown): void {
        const last: { message: DocumentReadReply } | undefined = receiveMessageOnPort(port);

        if (last === undefined) {
            reject(reason);

            return;
        }

        resolve(last.message);
    }

    function gone(): void {
        ended(new Error('the reader stopped'));
    }

    port.once('message', resolve);
    worker.once('error', ended);
    worker.once('exit', gone);
    until.addEventListener('abort', stopped, { once: true });

    try {
        port.postMessage(request);

        return await promise;
    } finally {
        until.removeEventListener('abort', stopped);
        port.off('message', resolve);
        worker.off('error', ended);
        worker.off('exit', gone);
    }
}
