import { describe, expect, it } from 'vitest';

import { unsentReasonOf } from '../../src/send/unsent-reason.js';

describe('the reason of a send that never wrote its request', () => {
    it('tells the total clock as the one of the connection, and a cut as a server not reached', () => {
        expect(unsentReasonOf('timeout-total')).toBe('timeout-connect');
        expect(unsentReasonOf('closed')).toBe('unreachable');
        expect(unsentReasonOf('proxy-cut')).toBe('proxy-failed');
    });

    it('keeps every other reason, which says the same before and after the request went out', () => {
        expect(unsentReasonOf('aborted')).toBe('aborted');
        expect(unsentReasonOf('tls')).toBe('tls');
        expect(unsentReasonOf('refused')).toBe('refused');
    });
});
