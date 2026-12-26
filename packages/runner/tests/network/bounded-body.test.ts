import { describe, expect, it } from 'vitest';

import { bodyTooLarge, boundedBody } from '../../src/network/bounded-body.js';

/** A body in chunks that says whether whoever read it let go of it. */
function bodyOf(...chunks: number[][]) {
    const state = { released: false };

    async function* read(): AsyncGenerator<Uint8Array> {
        try {
            for (const chunk of chunks) {
                yield await Promise.resolve(Uint8Array.from(chunk));
            }
        } finally {
            state.released = true;
        }
    }

    return { body: read(), state };
}

describe('a body read under a limit', () => {
    it('joins the chunks up to the limit itself', async () => {
        const { body } = bodyOf([1, 2], [3]);

        expect(await boundedBody(body, 3)).toEqual(Uint8Array.of(1, 2, 3));
    });

    it('fails past the limit and lets go of the stream', async () => {
        const { body, state } = bodyOf([1, 2], [3, 4], [5]);

        await expect(boundedBody(body, 3)).rejects.toEqual(bodyTooLarge(3));
        expect(state.released).toBe(true);
    });

    it('takes a megabyte when nobody says how much', async () => {
        const megabyte = new Uint8Array(1024 * 1024);

        async function* past(): AsyncGenerator<Uint8Array> {
            yield await Promise.resolve(megabyte);
            yield Uint8Array.of(1);
        }

        await expect(boundedBody(past())).rejects.toThrow('the answer is larger than 1 MB');
    });
});
