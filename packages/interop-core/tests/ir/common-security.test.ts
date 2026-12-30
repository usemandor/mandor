import { describe, expect, it } from 'vitest';

import { commonSecurity } from '../../src/ir/common-security.js';

describe('the security a document can say once', () => {
    it('is the one of those that ask, when they all ask for the same', () => {
        expect(commonSecurity([['bearerAuth'], ['bearerAuth'], []])).toEqual(['bearerAuth']);
    });

    it('is none when two ask for different ones', () => {
        expect(commonSecurity([['bearerAuth'], ['basicAuth']])).toBeUndefined();
    });

    it('is none when those that ask are the fewer, or nobody asks', () => {
        expect(commonSecurity([['bearerAuth'], [], []])).toBeUndefined();
        expect(commonSecurity([[], []])).toBeUndefined();
        expect(commonSecurity([])).toBeUndefined();
    });
});
