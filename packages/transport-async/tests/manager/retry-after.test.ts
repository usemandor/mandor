import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildLiveConnection } from '../../src/manager/live-connection.js';
import { retryAfter } from '../../src/manager/retry-after.js';

const HANDLERS = {
    onState: () => undefined,
    onMessage: () => undefined,
    onClosed: () => undefined,
    onSent: () => undefined,
    onNotice: () => undefined,
};

const SIZING = { batchSize: 10, batchWindowMs: 10, bufferMax: 10 };

const TRIES = { baseMs: 5, ceilingMs: 5, maxAttempts: 3, spread: 0 };

/** A connection that was open once, with a client that never dialed. */
function lost(transport: 'sse' | 'websocket' | 'graphql', maxAttempts = 3, attempts = 0) {
    const connection = buildLiveConnection(
        { connectionId: 'c', transport, url: 'http://localhost:1' },
        { ...HANDLERS, onActivity: () => undefined },
        SIZING,
        { ...TRIES, maxAttempts },
    );

    connection.openedOnce = true;
    connection.attempts = attempts;

    return connection;
}

afterEach(() => {
    vi.useRealTimers();
});

describe('what a close leads to (retryAfter)', () => {
    it('arms nothing when a stream is told there is no more', () => {
        vi.useFakeTimers();

        const after = retryAfter(lost('sse'), { code: 204, reason: '' }, () => undefined);

        expect(after).toEqual({ outcome: 'skipped', gaveUp: {}, farewell: true });
        expect(vi.getTimerCount()).toBe(0);
    });

    it('arms the next attempt while there are tries left', () => {
        vi.useFakeTimers();
        const retry = vi.fn();

        const after = retryAfter(lost('sse'), { code: 200, reason: '' }, retry);

        vi.advanceTimersByTime(5);

        expect(after).toEqual({ outcome: 'scheduled', gaveUp: {}, farewell: false });
        expect(retry).toHaveBeenCalledOnce();
    });

    it('says the tries ran out', () => {
        const after = retryAfter(lost('websocket', 3, 3), { code: 1006, reason: '' }, vi.fn());

        expect(after).toEqual({
            outcome: 'exhausted',
            gaveUp: { exhausted: true },
            farewell: false,
        });
    });

    it('ran out of nothing when there were never any tries', () => {
        const after = retryAfter(lost('websocket', 0), { code: 1006, reason: '' }, vi.fn());

        expect(after).toEqual({ outcome: 'exhausted', gaveUp: {}, farewell: false });
    });

    it('ends the tries on a fatal close, and leaves the window free to open again', () => {
        const after = retryAfter(lost('graphql'), { code: 4400, reason: '' }, vi.fn());

        expect(after).toEqual({ outcome: 'exhausted', gaveUp: {}, farewell: false });
    });

    it('asks once more with new credentials when an open socket is turned down', () => {
        vi.useFakeTimers();

        const after = retryAfter(lost('graphql'), { code: 4401, reason: '' }, vi.fn());

        expect(after.outcome).toBe('scheduled');
    });

    it('ends the tries when the return is turned down before it settled', () => {
        const after = retryAfter(lost('graphql', 3, 1), { code: 4401, reason: '' }, vi.fn());

        expect(after).toEqual({ outcome: 'exhausted', gaveUp: {}, farewell: false });
    });
});
