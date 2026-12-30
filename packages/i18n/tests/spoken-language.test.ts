import { describe, expect, it } from 'vitest';

import { LANGUAGE_CODES } from '../src/generated/resources.js';
import { spokenLanguageOf } from '../src/spoken-language.js';

describe('the language the app answers in', () => {
    it('is the first asked for that it speaks, whatever the region', () => {
        expect(spokenLanguageOf('sv-SE', 'pt-BR', 'es')).toBe('pt');
        expect(spokenLanguageOf('zh-Hans-CN')).toBe('zh');
    });

    it('is English when it speaks none of them, or nothing was asked', () => {
        expect(spokenLanguageOf('sv-SE')).toBe('en');
        expect(spokenLanguageOf()).toBe('en');
    });

    it.each(LANGUAGE_CODES)('has the words of %s', (code) => {
        expect(spokenLanguageOf(code)).toBe(code);
    });
});
