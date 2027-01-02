import { LIVE_EVENTS_KEPT, requestLiveSchema, type RequestLive } from '@mandor/ipc';
import type { HttpResponse } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LIVE_BATCH_MS, livePushOf } from '../../../../src/main/request/live-push.js';

const sendId = '6f1f9f4e-54b4-4f7a-9d55-2c4b1f1a7e10';
const response: HttpResponse = {
    status: 200,
    statusText: 'OK',
    httpVersion: '1.1',
    headers: [['content-type', 'text/event-stream']],
    body: null,
    sizes: { transferredBytes: 0, bodyBytes: 0, decoded: true },
    timings: { dnsMs: 0, connectMs: 0, tlsMs: 0, firstByteMs: 1, totalMs: 0, viaProxy: false },
    redirects: [],
    cookies: [],
};

let pushes: RequestLive[];
let released: number;
let held: number;

function pushing() {
    return livePushOf({
        sendId,
        tell: (push) => pushes.push(push),
        hold: () => {
            held += 1;

            return () => {
                released += 1;
            };
        },
    });
}

function batches(): Extract<RequestLive, { kind: 'events' }>[] {
    return pushes.filter((push) => push.kind === 'events');
}

beforeEach(() => {
    vi.useFakeTimers({ now: 1_000 });
    pushes = [];
    released = 0;
    held = 0;
});

afterEach(() => {
    vi.useRealTimers();
});

describe('pushing an answer of events to the window', () => {
    it('pushes the head at once and holds the send until it ends', () => {
        const live = pushing();

        live.head(response);

        expect(pushes).toEqual([{ kind: 'head', sendId, response }]);
        expect([held, released]).toEqual([1, 0]);

        live.close();

        expect(released).toBe(1);
        expect(batches()).toEqual([]);
    });

    it('gathers what arrives into one batch, stamped with when it arrived', () => {
        const live = pushing();

        live.events({ transferredBytes: 10, events: [{ data: 'one' }] });
        vi.setSystemTime(1_010);
        live.events({ transferredBytes: 20, events: [{ data: 'two', event: 'tick' }] });
        expect(pushes).toEqual([]);

        vi.advanceTimersByTime(LIVE_BATCH_MS);

        expect(pushes).toEqual([
            {
                kind: 'events',
                sendId,
                events: [
                    { at: 1_000, data: 'one' },
                    { at: 1_010, data: 'two', event: 'tick' },
                ],
                transferredBytes: 20,
                dropped: 0,
                oversized: 0,
            },
        ]);
        expect(requestLiveSchema.safeParse(pushes[0]).success).toBe(true);
    });

    it('pushes at most twenty times a second, however often the server writes', () => {
        const live = pushing();

        for (let ms = 0; ms < 1_000; ms += 1) {
            live.events({ transferredBytes: ms, events: [{ data: String(ms) }] });
            vi.advanceTimersByTime(1);
        }

        expect(batches().length).toBeLessThanOrEqual(1_000 / LIVE_BATCH_MS);
        expect(batches().flatMap((batch) => batch.events)).toHaveLength(1_000);
    });

    it('drops the oldest of a flood and says how many, and what was too big to list', () => {
        const live = pushing();
        const flood = Array.from({ length: 2_000 }, (_, sent) => ({ data: String(sent) }));

        for (let round = 0; round < 100; round += 1) {
            live.events({ transferredBytes: round, events: flood });
        }

        live.oversized();
        live.close();

        const [batch] = batches();

        expect(batches()).toHaveLength(1);
        expect(batch?.events).toHaveLength(LIVE_EVENTS_KEPT);
        expect(batch?.dropped).toBe(200_000 - LIVE_EVENTS_KEPT);
        expect(batch?.oversized).toBe(1);
        expect(vi.getTimerCount()).toBe(0);
    });
});
