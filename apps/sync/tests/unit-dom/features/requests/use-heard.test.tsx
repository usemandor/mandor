import { cleanup, renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useHeard } from '../../../../src/renderer/features/requests/hooks/useHeard.js';
import { liveStore } from '../../../../src/renderer/features/requests/lib/live-store.js';
import type { SendEntry } from '../../../../src/renderer/features/requests/responses.slice.js';
import { hearEvents, hearHead, SEND_ID } from '../../support/live-send.js';
import { httpResponseWith } from '../../support/http-response.js';

const SENDING: SendEntry = { sendId: SEND_ID, state: 'sending' };

beforeEach(() => {
    liveStore.getState().expect(SEND_ID);
});

afterEach(() => {
    cleanup();
    liveStore.getState().reset();
});

function heardOf(entry: SendEntry) {
    return renderHook((now: SendEntry) => useHeard(now), { initialProps: entry });
}

describe('the events heard of a send (useHeard)', () => {
    it.each<[string, SendEntry]>([
        ['a resource that never sent', { state: 'idle' }],
        ['a send with no head yet', SENDING],
        ['an answer with no send behind it', { response: httpResponseWith(), state: 'done' }],
        ['a send that failed before it left', { error: 'request-timeout', state: 'failed' }],
    ])('is nothing for %s', (_, entry) => {
        expect(heardOf(entry).result.current).toBeUndefined();
    });

    it('is nothing for an answer that brought no events, though the send was followed', () => {
        const done: SendEntry = { response: httpResponseWith(), sendId: SEND_ID, state: 'done' };

        expect(heardOf(done).result.current).toBeUndefined();
    });

    /** It feeds a context: a new value on every render would draw every reader again. */
    it('is the same value until something of it changes', () => {
        act(() => {
            hearHead();
        });

        const { result, rerender } = heardOf(SENDING);
        const first = result.current;

        rerender({ ...SENDING });
        expect(result.current).toBe(first);

        act(() => {
            hearEvents(['one']);
        });
        expect(result.current).not.toBe(first);
        expect(result.current).toMatchObject({ arriving: true, ending: undefined });
        expect(result.current?.events.map(({ data }) => data)).toEqual(['one']);
    });

    it('says a send that failed for any other reason than the reader was cut off', () => {
        act(() => {
            hearHead();
        });

        const { result, rerender } = heardOf(SENDING);

        rerender({ error: 'request-failed', sendId: SEND_ID, state: 'failed' });

        expect(result.current).toMatchObject({ arriving: false, ending: 'cut' });

        rerender({ error: 'request-aborted', sendId: SEND_ID, state: 'failed' });

        expect(result.current).toMatchObject({ arriving: false, ending: 'stopped' });
    });
});
