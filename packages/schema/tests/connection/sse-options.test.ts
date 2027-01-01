import { describe, expect, it } from 'vitest';

import { parseConnection } from '../../src/index.js';
import { sseOptionsSchema } from '../../src/connection/sse-options.js';

const STREAM = {
    environmentId: null,
    headers: [],
    id: 'news',
    name: 'News',
    transport: 'sse',
    url: 'https://example.com/events',
};

describe('sseOptionsSchema', () => {
    it('keeps the cap of one event and the certificate check', () => {
        const options = { maximumMessageSizeKiB: 64, verifyCertificate: false };

        expect(sseOptionsSchema.parse(options)).toEqual(options);
        expect(parseConnection({ ...STREAM, sse: options }).sse).toEqual(options);
    });

    it('refuses a size that could not hold one event', () => {
        expect(sseOptionsSchema.safeParse({ maximumMessageSizeKiB: 0 }).success).toBe(false);
    });

    it('refuses an address no event stream dials', () => {
        expect(() => parseConnection({ ...STREAM, url: 'wss://example.com/events' })).toThrow();
    });
});
