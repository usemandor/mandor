import { describe, expect, it } from 'vitest';

import { isEscaped } from '../../src/resolution/is-escaped.js';

describe('whether what starts at an index is escaped', () => {
    it.each([
        ['{{a}}', 0, false],
        ['\\{{a}}', 1, true],
        ['\\\\{{a}}', 2, false],
        ['\\\\\\{{a}}', 3, true],
    ])('counts the backslashes before it: %s', (text, index, escaped) => {
        expect(isEscaped(text, index)).toBe(escaped);
    });
});
