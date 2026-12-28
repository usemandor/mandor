import { describe, expect, it, vi } from 'vitest';

import type { StreamedBody } from '../../src/request/streamed-body.js';
import { watchedBody } from '../../src/send/watched-body.js';

/** A body of two pieces whose reads say when they were closed. */
function bodyOf(closed: () => void, failure?: Error): StreamedBody {
    async function* chunks(): AsyncGenerator<Uint8Array> {
        try {
            yield await Promise.resolve(Uint8Array.of(1));

            if (failure !== undefined) {
                throw failure;
            }

            yield Uint8Array.of(2);
        } finally {
            closed();
        }
    }

    return { byteLength: 2, chunks };
}

async function read(body: StreamedBody): Promise<number[]> {
    const bytes: number[] = [];

    for await (const piece of body.chunks()) {
        bytes.push(...piece);
    }

    return bytes;
}

function streamedOf(body: ReturnType<typeof watchedBody>['body']): StreamedBody {
    if (body === undefined || body instanceof Uint8Array) {
        throw new Error('not streamed');
    }

    return body;
}

describe('watchedBody', () => {
    it('leaves bytes held in memory as they are', () => {
        const bytes = Uint8Array.of(7);

        expect(watchedBody(bytes, new AbortController().signal).body).toBe(bytes);
        expect(watchedBody(undefined, new AbortController().signal).body).toBeUndefined();
    });

    it('stops reading at the next piece once the send is over, and that is no failure', async () => {
        const closed = vi.fn();
        const send = new AbortController();
        const watched = watchedBody(bodyOf(closed), send.signal);
        const source = streamedOf(watched.body).chunks()[Symbol.asyncIterator]();

        await source.next();
        send.abort();

        await expect(source.next()).rejects.toThrow();
        expect(watched.failure()).toBeUndefined();
        expect(closed).toHaveBeenCalledOnce();
    });

    it('keeps what reading the body threw, to fail the send with it', async () => {
        const failure = new Error('the file is gone');
        const watched = watchedBody(bodyOf(vi.fn(), failure), new AbortController().signal);

        await expect(read(streamedOf(watched.body))).rejects.toBe(failure);
        expect(watched.failure()).toBe(failure);
    });

    it('closes every read still open when the send ends', async () => {
        const closed = vi.fn();
        const watched = watchedBody(bodyOf(closed), new AbortController().signal);
        const source = streamedOf(watched.body).chunks()[Symbol.asyncIterator]();

        await source.next();
        await watched.close();

        expect(closed).toHaveBeenCalledOnce();
    });
});
