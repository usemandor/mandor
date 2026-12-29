import { describe, expect, it } from 'vitest';

import { interfaceLanguageOf } from '../../src/preference/interface-language-of.js';

const TEN = ['en', 'es', 'zh', 'hi', 'pt', 'fr', 'de', 'ja', 'ru', 'ko'].map((code) => ({
    code,
    direction: 'ltr' as const,
    name: code,
}));

describe('the language of the interface for what a system asks for', () => {
    it.each([
        ['es-PE', 'es'],
        ['pt-PT', 'pt'],
        ['zh-Hans-CN', 'zh'],
        ['zh-SG', 'zh'],
        ['hi-IN', 'hi'],
        ['fr', 'fr'],
    ])('reads %s as %s', (tag, code) => {
        expect(interfaceLanguageOf([tag], TEN)).toBe(code);
    });

    it.each(['zh-TW', 'zh-Hant', 'zh-HK'])(
        'does not take %s for the simplified script, whatever follows it',
        (tag) => {
            expect(interfaceLanguageOf([tag, 'zh'], TEN)).toBe('en');
        },
    );

    it('takes the first one it speaks of those asked for', () => {
        expect(interfaceLanguageOf(['ca-ES', 'es-ES', 'fr-FR'], TEN)).toBe('es');
    });

    it('speaks English when none is spoken, or nothing is a tag', () => {
        expect(interfaceLanguageOf(['ca', '*', ''], TEN)).toBe('en');
        expect(interfaceLanguageOf([], TEN)).toBe('en');
    });

    it('answers among the languages the app ships when none are given', () => {
        expect(interfaceLanguageOf(['es-AR'])).toBe('es');
    });
});
