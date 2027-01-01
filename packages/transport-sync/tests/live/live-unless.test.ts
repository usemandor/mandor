import { describe, expect, it, vi } from 'vitest';

import type { LiveHead, LivePort } from '../../src/live/live-port.js';
import { liveUnless } from '../../src/live/live-unless.js';

const head: LiveHead = {
    status: 302,
    statusText: 'Found',
    httpVersion: '1.1',
    headers: [],
    sizes: { headerBytes: 0, requestHeaderBytes: 0, requestBodyBytes: 0 },
    timings: { dnsMs: 0, connectMs: 0, tlsMs: 0, firstByteMs: 0, totalMs: 0, viaProxy: false },
};

describe('watching only the answer that stays', () => {
    it('opens nothing for a head another request follows, and asks the port for the rest', () => {
        const reader = { arrived: () => undefined, oversize: () => undefined };
        const port: LivePort = { maxEventBytes: 8, open: vi.fn(() => reader) };
        const watched = liveUnless(port, ({ status }) => status === 302);

        expect(watched?.maxEventBytes).toBe(8);
        expect(watched?.open(head)).toBeUndefined();
        expect(port.open).not.toHaveBeenCalled();
        expect(watched?.open({ ...head, status: 200 })).toBe(reader);
    });

    it('watches nothing when nobody does', () => {
        expect(liveUnless(undefined, () => false)).toBeUndefined();
    });
});
