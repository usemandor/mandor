import { describe, expect, it } from 'vitest';

import { callEndingOf, statusNameOf } from '../../../src/renderer/response/lib/call-ending.js';
import type { HeardEvent } from '../../../src/renderer/response/lib/heard-events.js';

const NOT_FOUND = { code: 5, details: [], message: 'no such feed', status: 'NOT_FOUND' };

function status(data: string): HeardEvent {
    return { data, event: 'status', seq: 3 };
}

describe('the end of a refused call, read back from its answer (callEndingOf)', () => {
    it('is read from the status the answer of a call ends in', () => {
        const ending = callEndingOf(status(JSON.stringify(NOT_FOUND)), 'call');

        expect(ending).toEqual(NOT_FOUND);
        expect(statusNameOf(NOT_FOUND)).toBe('NOT_FOUND (5)');
    });

    it('reads one that says no more than its code', () => {
        expect(callEndingOf(status('{"code":5,"status":"NOT_FOUND"}'), 'call')).toEqual({
            ...NOT_FOUND,
            message: '',
        });
    });

    it.each(['{', '[]', '{"code":"5"}', ''])('is no ending when it carries %j', (data) => {
        expect(callEndingOf(status(data), 'call')).toBeUndefined();
    });

    it('is none of a message, nor of an event a server of events calls that', () => {
        const data = JSON.stringify(NOT_FOUND);

        expect(callEndingOf({ data, seq: 1 }, 'call')).toBeUndefined();
        expect(callEndingOf(status(data), 'stream')).toBeUndefined();
    });
});
