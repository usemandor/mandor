import { deflateRawSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { BodyReader } from '../../src/body/read-body.js';
import type { SpillPort } from '../../src/request/sync-request.js';
import { memorySpill } from '../support/memory-spill.js';

function port(spill: ReturnType<typeof memorySpill>, thresholdBytes = 1 << 20): SpillPort {
    return {
        thresholdBytes,
        open: () => Promise.resolve(spill),
    };
}

describe('BodyReader under the size limit of the request', () => {
    it('keeps the body up to the limit and names it too-large when it grows past it', async () => {
        const spill = memorySpill();
        const reader = BodyReader.start([], port(spill, 4), 8);

        reader.onWireChunk(Buffer.alloc(6, 0x65));
        expect(reader.failure).toBeUndefined();
        reader.onWireChunk(Buffer.alloc(6, 0x65));
        expect(reader.failure).toMatchObject({ reason: 'too-large' });

        await expect(reader.finish()).resolves.toMatchObject({
            failure: { reason: 'too-large' },
            body: { kind: 'spilled', bytes: 8 },
            sizes: { transferredBytes: 12, bodyBytes: 8 },
        });
        expect(spill.written()).toHaveLength(8);
        expect(spill.finished()).toBe(true);
        expect(spill.aborted()).toBe(false);
    });

    /** A small gzip can open into a huge body: the limit counts what it decodes to. */
    it('counts the decoded bytes against the limit, not only the wire', async () => {
        const reader = BodyReader.start(['gzip'], port(memorySpill()), 1_000);

        reader.onWireChunk(gzipSync(Buffer.alloc(10_000, 0x66)));

        await expect(reader.finish()).resolves.toMatchObject({
            failure: { reason: 'too-large' },
        });
    });

    it('cuts a bare deflate bomb at the limit as well', async () => {
        const spill = memorySpill();
        const reader = BodyReader.start(['deflate'], port(spill, 10), 40_000);

        reader.onWireChunk(deflateRawSync(Buffer.alloc(1 << 20)));

        await expect(reader.finish()).resolves.toMatchObject({
            failure: { reason: 'too-large' },
        });
        expect(spill.written().length).toBeLessThanOrEqual(40_000);
    });

    /** A gzip bomb: a few bytes on the wire open into far more than the limit, all in one chunk. */
    it('stops decoding the moment the body passes the limit, and keeps nothing past it', async () => {
        const spill = memorySpill();
        const reader = BodyReader.start(['gzip'], port(spill, 10), 40_000);

        reader.onWireChunk(gzipSync(Buffer.alloc(1 << 20)));

        await expect(reader.finish()).resolves.toMatchObject({
            failure: { reason: 'too-large' },
        });
        expect(spill.written().length).toBeLessThanOrEqual(40_000);
    });
});
