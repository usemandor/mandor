import { describe, expect, it } from 'vitest';

import { closedBecause } from '../../src/manager/closed-because.js';
import { SseUnreadableError } from '../../src/sse/sse-unreadable-error.js';

// The words come from `failure-answer.ts`.
describe('what a retry push says of the attempt before it', () => {
    const raised = new Error('Invalid URL: ws//x');

    it('carries the words of the library for a failed attempt it has no name for', () => {
        expect(closedBecause(false, 'unknown', raised)).toEqual({
            reason: 'unknown',
            answer: 'Invalid URL: ws//x',
        });
    });

    it('stays quiet about a live socket that only dropped', () => {
        expect(closedBecause(true, 'unknown', raised)).toEqual({});
        expect(closedBecause(true, 'closed', raised)).toEqual({});
    });

    it('says a live stream was dropped for bytes nobody could read, with nothing to quote', () => {
        const raised = new SseUnreadableError(new Error('incorrect header check'));

        expect(closedBecause(true, 'unreadable', raised)).toEqual({ reason: 'unreadable' });
    });
});
