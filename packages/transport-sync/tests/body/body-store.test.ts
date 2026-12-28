import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { BodyStore } from '../../src/body/body-store.js';
import { memorySpill } from '../support/memory-spill.js';

function store(spill: ReturnType<typeof memorySpill>, thresholdBytes: number): BodyStore {
    return new BodyStore({ thresholdBytes, open: () => Promise.resolve(spill) });
}

describe('BodyStore', () => {
    it('keeps a body under the threshold in memory', async () => {
        const kept = store(memorySpill(), 100);

        kept.keep(Buffer.from('small'));
        kept.keep(Buffer.alloc(0));

        await expect(kept.finish()).resolves.toEqual({
            kind: 'inline',
            bytes: Buffer.from('small'),
        });
        expect(kept.bytes).toBe(5);
    });

    it('files a body past the threshold with its count and hash', async () => {
        const spill = memorySpill();
        const kept = store(spill, 4);

        kept.keep(Buffer.from('past '));
        kept.keep(Buffer.from('four'));

        await expect(kept.finish()).resolves.toEqual({
            kind: 'spilled',
            ref: 'spill-ref',
            bytes: 9,
            sha256: createHash('sha256').update('past four').digest('hex'),
        });
        expect(spill.written().toString()).toBe('past four');
    });

    it('rejects and discards the file when writing into it fails', async () => {
        const spill = memorySpill();
        const kept = new BodyStore({
            thresholdBytes: 1,
            open: () =>
                Promise.resolve({
                    ...spill,
                    write: () => Promise.reject(new Error('the disk is full')),
                }),
        });

        kept.keep(Buffer.from('abc'));

        await expect(kept.finish()).rejects.toThrow('the disk is full');
        await kept.discard();
        expect(spill.aborted()).toBe(true);
    });
});
