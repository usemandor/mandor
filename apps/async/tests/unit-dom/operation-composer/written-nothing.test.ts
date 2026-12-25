import { describe, expect, it } from 'vitest';

import { writtenNothing } from '../../../src/renderer/operation-composer/written-nothing.js';

describe('an operation with nothing written in it (written-nothing)', () => {
    it.each([
        { query: '', variables: '' },
        { query: ' \n\t', variables: '  ' },
    ])('is one whose query and variables hold only blanks: %j', (graphql) => {
        expect(writtenNothing(graphql)).toBe(true);
    });

    it.each([
        { query: '{ a }', variables: '' },
        { query: '', variables: '{}' },
    ])('is not one with either of the two written: %j', (graphql) => {
        expect(writtenNothing(graphql)).toBe(false);
    });
});
