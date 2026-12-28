import { describe, expect, it } from 'vitest';

import { withSetAside } from '../../../../../src/renderer/features/requests/lib/set-aside-codes.js';

describe('the codes a request does not take from above', () => {
    it('adds a code once, whatever its letter case', () => {
        expect(withSetAside(undefined, '4xx', true)).toEqual(['4XX']);
        expect(withSetAside(['4XX'], '4xx', true)).toEqual(['4XX']);
    });

    it('takes a code back, and says nothing when none is left', () => {
        expect(withSetAside(['401', '404'], '401', false)).toEqual(['404']);
        expect(withSetAside(['401'], '401', false)).toBeUndefined();
    });
});
