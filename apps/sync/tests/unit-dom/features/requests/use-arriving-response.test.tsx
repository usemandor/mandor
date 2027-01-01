import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useArrivingResponse } from '../../../../src/renderer/features/requests/hooks/useArrivingResponse.js';
import { liveStore } from '../../../../src/renderer/features/requests/lib/live-store.js';
import { hearEvents, hearHead, SEND_ID } from '../../support/live-send.js';

beforeEach(() => {
    vi.useFakeTimers({
        toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'],
    });
    liveStore.getState().expect(SEND_ID);
});

afterEach(() => {
    cleanup();
    liveStore.getState().reset();
    vi.useRealTimers();
});

function wait(ms: number): void {
    act(() => {
        vi.advanceTimersByTime(ms);
    });
}

function arriving(sendId = SEND_ID) {
    return renderHook(() => useArrivingResponse(sendId));
}

describe('the answer of a send still arriving (useArrivingResponse)', () => {
    it('is nothing, and runs no clock, until the answer says it brings events', () => {
        const unheard = arriving('5b1f0b8e-1111-4222-8333-944455556666');
        const { result } = arriving();

        expect(unheard.result.current).toBeUndefined();
        expect(result.current).toBeUndefined();
        expect(vi.getTimerCount()).toBe(0);
    });

    /** A server that thinks for a while before its head: the time it took is already gone by. */
    it('counts the time before the head as soon as the head is in', () => {
        const { result } = arriving();

        wait(3000);
        act(() => {
            hearHead();
        });

        expect(result.current?.timings.totalMs).toBe(3000);
    });

    it('carries the head, the weight of the body so far and a time that keeps running', () => {
        const { result } = arriving();

        act(() => {
            hearHead();
            hearEvents(['one'], 700);
        });
        wait(1000);

        expect(result.current).toMatchObject({
            status: 200,
            sizes: { transferredBytes: 700, bodyBytes: 700 },
            timings: { totalMs: 1000, firstByteMs: 40 },
        });
    });

    it('stops its clock once nobody reads it', () => {
        const { unmount } = arriving();

        act(() => {
            hearHead();
        });
        unmount();

        expect(vi.getTimerCount()).toBe(0);
    });
});
