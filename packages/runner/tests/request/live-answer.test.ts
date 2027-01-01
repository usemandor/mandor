import { LIVE_EVENT_BYTES } from '@mandor/ipc';
import type { LiveHead } from '@mandor/transport-sync';
import { describe, expect, it } from 'vitest';

import { livePortOf } from '../../src/request/live-answer.js';

const head: LiveHead = {
    status: 200,
    statusText: 'OK',
    httpVersion: '1.1',
    headers: [
        ['content-type', 'text/event-stream'],
        ['set-cookie', 'session=abc'],
    ],
    sizes: { headerBytes: 60, requestHeaderBytes: 40, requestBodyBytes: 0 },
    timings: { dnsMs: 1, connectMs: 2, tlsMs: 0, firstByteMs: 5, totalMs: 0, viaProxy: false },
};

describe('telling whoever sends of an answer of events', () => {
    it('opens no port when nobody listens', () => {
        expect(livePortOf(undefined, 'http://example.test/events')).toBeUndefined();
    });

    it('tells the head as an answer with nothing of its body yet', () => {
        const heads: unknown[] = [];
        const port = livePortOf(
            { head: (one) => heads.push(one), events: () => undefined, oversized: () => undefined },
            'http://example.test/events',
        );

        expect(port?.maxEventBytes).toBe(LIVE_EVENT_BYTES);
        port?.open(head);

        expect(heads).toEqual([
            expect.objectContaining({
                status: 200,
                headers: head.headers,
                body: null,
                sizes: { ...head.sizes, transferredBytes: 0, bodyBytes: 0, decoded: true },
                redirects: [],
                cookies: [expect.objectContaining({ name: 'session', domain: 'example.test' })],
            }),
        ]);
    });

    it('passes on the events and the ones too big to list', () => {
        const heard: unknown[] = [];
        const port = livePortOf(
            {
                head: () => undefined,
                events: (piece) => heard.push(piece),
                oversized: () => heard.push('oversized'),
            },
            'http://example.test/events',
        );
        const reader = port?.open(head);
        const piece = { transferredBytes: 9, events: [{ data: 'one' }] };

        reader?.arrived(piece);
        reader?.oversize();

        expect(heard).toEqual([piece, 'oversized']);
    });
});
