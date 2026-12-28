import { describe, expect, it } from 'vitest';

import { spelledClasses } from '../../src/schema-to-value/spelled-classes.js';

describe('a Unicode class written as characters', () => {
    it.each(['^\\p{L}+$', '^[\\p{L} ]{2,20}$', '^\\P{L}\\p{Nd}[\\p{P}-]$', '^\\\\p{2}\\p{Lu}$'])(
        'keeps what %s takes',
        (pattern) => {
            const spelled = spelledClasses(pattern) ?? '';

            expect(spelled).not.toContain('\\p{L');
            expect(new RegExp(spelled, 'u').source).toBe(spelled);
        },
    );

    it('draws from the script the class names', () => {
        expect(spelledClasses('\\p{Script=Greek}')).toMatch(/^\[\p{Script=Greek}+\]$/u);
    });

    it('answers none for a class it has no character for', () => {
        expect(spelledClasses('\\p{Cs}')).toBeUndefined();
    });
});
