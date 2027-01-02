import { describe, expect, it } from 'vitest';

import { fromRawHeaders } from '../../src/metadata/from-raw-headers.js';
import type { MetadataEntry } from '../../src/metadata/metadata-entry.js';
import { MetadataError } from '../../src/metadata/metadata-error.js';
import { toMetadata } from '../../src/metadata/to-metadata.js';

describe('toMetadata', () => {
    it('lowers and trims keys, keeps repeats and sets the user agent apart', () => {
        const { metadata, userAgent } = toMetadata([
            { key: ' X-A ', value: '1' },
            { key: 'x-a', value: '2' },
            { key: 'User-Agent', value: 'me' },
            { key: 'x-b-bin', value: 'AAE=' },
        ]);

        expect(metadata.get('x-a')).toEqual(['1', '2']);
        expect(metadata.get('x-b-bin')).toEqual([Buffer.from([0, 1])]);
        expect(metadata.get('user-agent')).toEqual([]);
        expect(userAgent).toBe('me');
        expect(toMetadata().userAgent).toBeUndefined();
    });

    it.each<[MetadataEntry, string]>([
        [{ key: 'TE', value: 'x' }, 'metadata "te" is written by gRPC itself'],
        [{ key: ':path', value: 'x' }, 'is written by gRPC itself'],
        // The server resets the call over a length that is not the one of its frames.
        [{ key: 'Content-Length', value: '1' }, 'metadata "content-length" is written by gRPC'],
        [{ key: 'HTTP2-Settings', value: 'x' }, 'metadata "http2-settings" is written by gRPC'],
        [{ key: 'x-bin', value: 'no!' }, 'needs its value in base64'],
        [{ key: 'bad key', value: 'x' }, 'metadata "bad key"'],
        [{ key: 'x', value: 'línea\nrota' }, 'metadata "x"'],
    ])('refuses %o saying which and why', (entry, message) => {
        expect(() => toMetadata([entry])).toThrow(MetadataError);
        expect(() => toMetadata([entry])).toThrow(message);
    });
});

describe('fromRawHeaders', () => {
    it('keeps repeats apart, splits binary values and drops what is asked', () => {
        const raw = [':status', '200', 'X-A', '1, 2', 'x-a', '3', 'x-bin', 'AAE, /w', 'skip', 'no'];

        expect(fromRawHeaders(raw, new Set(['skip']))).toEqual([
            { key: 'x-a', value: '1, 2' },
            { key: 'x-a', value: '3' },
            { key: 'x-bin', value: 'AAE=' },
            { key: 'x-bin', value: '/w==' },
        ]);
        expect(fromRawHeaders([':status', '200', 'odd'])).toEqual([]);
    });
});
