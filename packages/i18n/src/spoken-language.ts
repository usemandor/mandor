import { interfaceLanguageOf } from '@mandor/schema';

import { DEFAULT_LANGUAGE, LANGUAGE_CODES, type Language } from './generated/resources.js';

/** The language the app answers in for the tags asked for, most wanted first, or English. */
export function spokenLanguageOf(...tags: string[]): Language {
    const code = interfaceLanguageOf(tags);

    return LANGUAGE_CODES.find((each) => each === code) ?? DEFAULT_LANGUAGE;
}
