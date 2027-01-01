import { describe, expect, it } from 'vitest';

import { streamed, streamLimit } from '../../../src/mcp/stream-limit.js';

describe('how much of a stream a send hears', () => {
    it('tells nothing of an answer that brought no events', () => {
        const limit = streamLimit({}, new AbortController().signal);

        expect(limit.told(null)).toBeUndefined();
        expect(streamed({ passed: true }, undefined)).toEqual({ passed: true });
    });

    it('counts an event too large to list and cuts the send at the count', () => {
        const limit = streamLimit({ maxEvents: 1 }, new AbortController().signal);

        limit.live.oversized();
        limit.end();

        expect(limit.signal.aborted).toBe(true);
    });

    it('keeps the failure of a stream the server cut', () => {
        const view = { passed: false, error: { code: 'request-failed' } };

        expect(streamed(view, { events: 1, stopped: 'cut' })).toMatchObject(view);
    });
});
