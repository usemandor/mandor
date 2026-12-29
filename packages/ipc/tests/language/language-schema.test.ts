import { describe, expect, it } from 'vitest';

import { INTERFACE_LANGUAGES } from '@mandor/schema';

import { languageSchema } from '../../src/language/language-schema.js';

describe('languageSchema', () => {
    it.each(INTERFACE_LANGUAGES.map(({ code }) => code))('accepts %s, which ships', (code) => {
        expect(languageSchema.parse(code)).toBe(code);
    });

    it('rejects a language nobody translated to', () => {
        expect(languageSchema.safeParse('ca').success).toBe(false);
    });
});
