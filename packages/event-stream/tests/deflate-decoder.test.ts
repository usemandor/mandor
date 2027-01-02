import { pipeline, Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { deflateRawSync, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { createDeflateDecoder } from '../src/deflate-decoder.js';

const TEXT = Buffer.from('deflated '.repeat(100));

/** What the decoder makes of a body that arrives in the chunks given. */
function decoded(...chunks: Buffer[]): Promise<Buffer> {
    const decoder = createDeflateDecoder();

    pipeline(Readable.from(chunks), decoder, () => undefined);

    return buffer(decoder);
}

describe('the decoder of a deflate body', () => {
    it.each([
        ['wrapped in zlib', deflateSync(TEXT)],
        ['bare', deflateRawSync(TEXT)],
    ])('reads a stream %s, however it is cut into chunks', async (_form, wire) => {
        await expect(
            decoded(wire.subarray(0, 1), wire.subarray(1, 5), wire.subarray(5)),
        ).resolves.toEqual(TEXT);
    });

    it('tells the format by the first byte, not by an empty chunk before it', async () => {
        await expect(decoded(Buffer.alloc(0), deflateSync(TEXT))).resolves.toEqual(TEXT);
    });

    /** The last four bytes of the zlib form are its checksum: a body without them is all there. */
    it('gives what a stream without its end carried', async () => {
        await expect(decoded(deflateSync(TEXT).subarray(0, -4))).resolves.toEqual(TEXT);
    });

    /** The library never says it took a chunk that goes on past the end, and the send hung there. */
    it.each([
        ['in the same chunk', [Buffer.concat([deflateSync(TEXT), Buffer.from('more')])]],
        ['in chunks of its own', [deflateSync(TEXT), Buffer.from('mo'), Buffer.from('re')]],
        [
            'in the chunk of the end and in others',
            [Buffer.concat([deflateSync(TEXT), Buffer.from('mo')]), Buffer.from('re')],
        ],
    ])('ends where the stream does when more is written %s', async (_where, chunks) => {
        await expect(decoded(...chunks)).resolves.toEqual(TEXT);
    });

    it('fails on bytes that are no deflate stream', async () => {
        await expect(decoded(Buffer.from('not compressed at all'))).rejects.toThrow(
            'invalid block type',
        );
    });

    it('ends empty when no byte arrives', async () => {
        await expect(decoded()).resolves.toEqual(Buffer.alloc(0));
    });
});
