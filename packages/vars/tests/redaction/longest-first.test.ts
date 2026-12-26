import { describe, expect, it } from 'vitest';

import { longestFirst } from '../../src/index.js';

describe('the spellings of a secret in order', () => {
    it('puts the longest first and each one once, without touching what it was given', () => {
        const given = ['ab', 'abcd', 'ab', 'abc'];

        expect(longestFirst(given)).toEqual(['abcd', 'abc', 'ab']);
        expect(given).toEqual(['ab', 'abcd', 'ab', 'abc']);
    });
});
