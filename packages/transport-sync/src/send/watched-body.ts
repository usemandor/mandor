import type { SendBody, StreamedBody } from '../request/streamed-body.js';

/** The body of one send, and what became of reading it. */
export type WatchedBody = {
    body: SendBody | undefined;
    /** What reading the body threw while the send was alive: the send fails with that error. */
    failure: () => Error | undefined;
    /** Ends every read still open, so no file stays held after the send. */
    close: () => Promise<void>;
};

type Reads = {
    open: Set<AsyncIterator<Uint8Array>>;
    failed: Error | undefined;
};

async function* untilCancelled(
    source: AsyncIterator<Uint8Array>,
    signal: AbortSignal,
): AsyncGenerator<Uint8Array> {
    for (;;) {
        signal.throwIfAborted();

        const next = await source.next();

        if (next.done === true) {
            return;
        }

        yield next.value;
    }
}

/** One read of the body, which stops at the next piece once the send is over. */
async function* watchedPieces(
    body: StreamedBody,
    signal: AbortSignal,
    reads: Reads,
): AsyncGenerator<Uint8Array> {
    const source = body.chunks()[Symbol.asyncIterator]();

    reads.open.add(source);

    try {
        yield* untilCancelled(source, signal);
    } catch (error) {
        if (!signal.aborted) {
            reads.failed ??= error as Error;
        }

        throw error;
    } finally {
        reads.open.delete(source);
        await source.return?.();
    }
}

/**
 * A streamed body tied to the send it goes in: the cancel and the total clock stop its reading,
 * a failure of its source is kept to be thrown as it is, and the end of the send closes it.
 */
export function watchedBody(body: SendBody | undefined, signal: AbortSignal): WatchedBody {
    const reads: Reads = { open: new Set(), failed: undefined };
    const watched =
        body === undefined || body instanceof Uint8Array
            ? body
            : { ...body, chunks: () => watchedPieces(body, signal, reads) };

    return {
        body: watched,
        failure: () => reads.failed,
        close: async () => {
            await Promise.all([...reads.open].map(async (source) => source.return?.()));
        },
    };
}
