import {
    brotliCompressSync,
    deflateRawSync,
    deflateSync,
    gzipSync,
    zstdCompressSync,
} from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { textOfAnswer, unpacked } from '../../src/network/answer-content.js';

const TEXT = 'hola '.repeat(50);
const PLAIN = new TextEncoder().encode(TEXT);
const ROOM = 1024;

async function read(bytes: Uint8Array, encoding: string | null): Promise<string> {
    return new TextDecoder().decode(await unpacked(bytes, encoding, ROOM));
}

describe('the content of an answer', () => {
    it.each([
        ['gzip', gzipSync(PLAIN)],
        ['X-GZIP', gzipSync(PLAIN)],
        ['deflate', deflateSync(PLAIN)],
        ['deflate', deflateRawSync(PLAIN)],
        ['br', brotliCompressSync(PLAIN)],
        ['zstd', zstdCompressSync(PLAIN)],
        ['gzip, identity, br', brotliCompressSync(gzipSync(PLAIN))],
    ])('undoes %s', async (encoding, bytes) => {
        expect(await read(bytes, encoding)).toBe(TEXT);
    });

    it.each([null, '', 'identity', 'constructor', 'gzip, unheard-of'])(
        'leaves the bytes as they came for %s',
        async (encoding) => {
            expect(await read(PLAIN, encoding)).toBe(TEXT);
        },
    );

    it('undoes no more than five codings', async () => {
        const six = Array.from({ length: 6 }).reduce<Uint8Array>((bytes) => gzipSync(bytes), PLAIN);

        expect(await unpacked(six, Array(6).fill('gzip').join(','), ROOM)).toBe(six);
    });

    it('takes an empty body whatever its header says', async () => {
        expect(await read(new Uint8Array(), 'gzip')).toBe('');
    });

    it('fails past the limit as any answer past it, and on bytes that are not packed', async () => {
        await expect(unpacked(gzipSync(PLAIN), 'gzip', 10)).rejects.toThrow(
            'the answer is larger than',
        );
        await expect(unpacked(PLAIN, 'gzip', ROOM)).rejects.toThrow('incorrect header check');
    });

    it('reads the text in the charset of its type, and in UTF-8 without one', () => {
        expect(textOfAnswer(Uint8Array.of(0xf1), 'text/plain; charset=iso-8859-1')).toBe('ñ');
        expect(textOfAnswer(new TextEncoder().encode('ñ'), null)).toBe('ñ');
    });
});
