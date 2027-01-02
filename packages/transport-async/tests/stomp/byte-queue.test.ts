import { describe, expect, it } from 'vitest';

import { ByteQueue } from '../../src/stomp/byte-queue.js';

describe('the bytes waiting to be read', () => {
    it('gives them back in order, as copies, across many pushes and takes', () => {
        const queue = new ByteQueue();
        const sent = Buffer.from(Array.from({ length: 40_000 }, (_, index) => index % 251));
        const taken: Uint8Array[] = [];

        for (let from = 0; from < sent.length; from += 1_000) {
            queue.push(sent.subarray(from, from + 1_000));
            taken.push(queue.take(300));
        }

        taken.push(queue.take(queue.length));

        expect(Buffer.concat(taken).equals(sent)).toBe(true);
        expect(queue.length).toBe(0);
    });

    it('finds a byte only inside the span asked for', () => {
        const queue = new ByteQueue();

        queue.push(Buffer.from('ab\ncd\n'));
        queue.skip(1);

        expect(queue.indexOf(0x0a, 0)).toBe(1);
        expect(queue.indexOf(0x0a, 2)).toBe(4);
        expect(queue.indexOf(0x0a, 2, 4)).toBe(-1);
        expect(queue.at(0)).toBe('b'.charCodeAt(0));
        expect(queue.at(9)).toBeUndefined();
    });

    it('has no byte past its last one, however much it once held', () => {
        const queue = new ByteQueue();

        queue.push(Buffer.from('\n'));
        queue.skip(1);

        expect(queue.at(0)).toBeUndefined();
        expect(queue.at(-1)).toBeUndefined();
        expect(queue.indexOf(0x0a, 0, 5)).toBe(-1);
    });

    it('lets go of a buffer that grew large once it is empty, and keeps working', () => {
        const queue = new ByteQueue();

        queue.push(new Uint8Array(512 * 1024));
        queue.skip(queue.length);
        queue.push(Buffer.from('ok'));

        expect(Buffer.from(queue.take(2)).toString()).toBe('ok');
    });
});
