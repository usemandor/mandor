import { describe, expect, it } from 'vitest';

import { binaryBytesOf } from '../../src/message/binary-bytes.js';
import {
    BINARY_ENCODINGS,
    sentBinaryEncoding,
    storedBinaryEncoding,
} from '../../src/message/binary-encoding.js';

describe('the encoding a file keeps and a send names', () => {
    it('keeps only what differs from text, on a binary payload', () => {
        expect(storedBinaryEncoding('binary', 'hex')).toBe('hex');
        expect(storedBinaryEncoding('binary', 'text')).toBeUndefined();
        expect(storedBinaryEncoding('json', 'hex')).toBeUndefined();
    });

    it('names text on a binary payload that says nothing', () => {
        expect(sentBinaryEncoding('binary', undefined)).toBe('text');
        expect(sentBinaryEncoding('binary', 'base64')).toBe('base64');
        expect(sentBinaryEncoding('text', 'base64')).toBeUndefined();
    });
});

describe('the bytes of a binary payload', () => {
    it('is written as text, base64 or hex, text first', () => {
        expect(BINARY_ENCODINGS).toEqual(['text', 'base64', 'hex']);
    });

    it('are the UTF-8 of a payload written as text', () => {
        expect(binaryBytesOf('añ\n', 'text')).toEqual(Uint8Array.of(97, 195, 177, 10));
    });

    it('reads hexadecimal with spaces and line breaks, in either case', () => {
        expect(binaryBytesOf(' 00 01\r\nfF\t7a ', 'hex')).toEqual(Uint8Array.of(0, 1, 255, 122));
    });

    it('reads no hexadecimal with a lone digit or with another letter', () => {
        expect(binaryBytesOf('0', 'hex')).toBeNull();
        expect(binaryBytesOf('zz', 'hex')).toBeNull();
        expect(binaryBytesOf('0x01', 'hex')).toBeNull();
    });

    it('reads base64 with line breaks, the url alphabet and no padding', () => {
        const bytes = Uint8Array.of(251, 255, 254, 1);

        expect(binaryBytesOf('+//+\nAQ==', 'base64')).toEqual(bytes);
        expect(binaryBytesOf('-__-AQ', 'base64')).toEqual(bytes);
    });

    it('reads no base64 off its alphabet or cut short', () => {
        expect(binaryBytesOf('no es base64!', 'base64')).toBeNull();
        expect(binaryBytesOf('A', 'base64')).toBeNull();
    });

    it('is no byte at all for an empty payload', () => {
        for (const encoding of BINARY_ENCODINGS) {
            expect(binaryBytesOf('', encoding)).toEqual(new Uint8Array());
        }
    });
});
