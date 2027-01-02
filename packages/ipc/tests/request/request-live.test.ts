import { describe, expect, it } from 'vitest';

import { LIVE_EVENTS_KEPT, requestLiveSchema } from '../../src/index.js';

const sendId = '6f1f9f4e-54b4-4f7a-9d55-2c4b1f1a7e10';
const response = {
    status: 200,
    statusText: 'OK',
    httpVersion: '1.1',
    headers: [['content-type', 'text/event-stream']],
    body: null,
    sizes: { transferredBytes: 0, bodyBytes: 0, decoded: true },
    timings: {
        dnsMs: 1,
        connectMs: 1,
        tlsMs: 0,
        firstByteMs: 4,
        totalMs: 0,
        viaProxy: false,
    },
    redirects: [],
    cookies: [],
};
const events = {
    kind: 'events',
    sendId,
    events: [
        { at: 1, data: 'one', event: 'tick', eventId: '7' },
        { at: 2, data: 'two' },
    ],
    transferredBytes: 32,
    dropped: 0,
    oversized: 0,
};

describe('what a live answer pushes', () => {
    it('carries the head and then batches of events', () => {
        const head = { kind: 'head', sendId, response };

        expect(requestLiveSchema.parse(head)).toEqual(head);
        expect(requestLiveSchema.parse(events)).toEqual(events);
    });

    it('refuses more events in a batch than the window keeps', () => {
        const many = Array.from({ length: LIVE_EVENTS_KEPT + 1 }, () => ({ at: 1, data: '' }));

        expect(requestLiveSchema.safeParse({ ...events, events: many }).success).toBe(false);
    });

    it('refuses a send without an id, a key of its own and a kind it does not know', () => {
        expect(requestLiveSchema.safeParse({ ...events, sendId: 'x' }).success).toBe(false);
        expect(requestLiveSchema.safeParse({ ...events, extra: 1 }).success).toBe(false);
        expect(requestLiveSchema.safeParse({ ...events, kind: 'end' }).success).toBe(false);
    });
});
