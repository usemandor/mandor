import { interfaceLanguageOf } from '@mandor/schema';

import { DEFAULT_LANGUAGE, LANGUAGE_CODES, type Language } from './generated/resources.js';

/** The language the app answers in for a tag: one it ships, or English. */
export function spokenLanguageOf(tag: string): Language {
    const code = interfaceLanguageOf([tag]);

    return LANGUAGE_CODES.find((each) => each === code) ?? DEFAULT_LANGUAGE;
}
