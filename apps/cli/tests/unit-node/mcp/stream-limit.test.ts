import { describe, expect, it } from 'vitest';

import { streamed, streamLimit } from '../../../src/mcp/stream-limit.js';

describe('how much of a stream a send hears', () => {
    it('tells nothing of an answer that brought no events', () => {
        const limit = streamLimit({}, new AbortController().signal);

        expect(limit.told(null)).toBeUndefined();
        const view = { passed: true, error: null, tests: [] };

        expect(streamed(view, undefined)).toBe(view);
    });

    it('counts an event too large to list and cuts the send at the count', () => {
        const limit = streamLimit({ maxEvents: 1 }, new AbortController().signal);

        limit.live.oversized();
        limit.end();

        expect(limit.signal.aborted).toBe(true);
    });

    it('keeps the failure of a stream the server cut', () => {
        const view = { passed: false, error: { code: 'request-failed' }, tests: [] };

        expect(streamed(view, { events: 1, stopped: 'cut' })).toMatchObject(view);
    });

    it('takes the abort of a limit out of a step no test failed', () => {
        const tests = [{ passed: true }];
        const view = { passed: false, error: { code: 'request-aborted' }, tests };

        expect(streamed(view, { events: 1, stopped: 'maxSeconds' })).toMatchObject({
            error: null,
            failure: null,
            passed: true,
        });
    });

    it('fails a step a limit stopped when one of its tests failed', () => {
        const tests = [{ passed: true }, { passed: false }];
        const view = { passed: false, error: { code: 'request-aborted' }, tests };

        expect(streamed(view, { events: 1, stopped: 'maxEvents' })).toMatchObject({
            error: null,
            failure: 'tests',
            passed: false,
        });
    });

    it('keeps an error that is not the abort of the limit', () => {
        const view = { passed: false, error: { code: 'request-failed' }, tests: [] };

        expect(streamed(view, { events: 1, stopped: 'maxEvents' })).toMatchObject(view);
    });
});
