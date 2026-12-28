import { describe, expect, it } from 'vitest';

import { byCause, causeOf } from '../../../src/report/cause-of.js';
import { FAILED, PASSED } from '../support/runs.js';

describe('the cause that stopped a request', () => {
    it('is its error as one text, and none for a request with no error', () => {
        expect(causeOf(FAILED)).toBe('request-unreachable: connect ECONNREFUSED');
        expect(causeOf(PASSED)).toBeNull();
    });

    it('tells apart two that failed alike and left other names undefined', () => {
        const named = { ...FAILED, undefinedVariables: ['port', 'host'] };
        const same = { ...FAILED, undefinedVariables: ['host', 'port'] };

        expect(causeOf(named)).toBe(causeOf(same));
        expect(byCause([FAILED, named, same])).toEqual([[FAILED], [named, same]]);
    });

    it('groups the requests it stopped where the first one is, and leaves the rest alone', () => {
        const other = { ...FAILED, id: 'orders/other' };

        expect(byCause([FAILED, PASSED, other, PASSED])).toEqual([
            [FAILED, other],
            [PASSED],
            [PASSED],
        ]);
    });
});
