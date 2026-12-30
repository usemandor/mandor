import { createInstance, type i18n } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { DEFAULT_LANGUAGE, DEFAULT_NAMESPACE } from './generated/resources.js';
import { requireMessages } from './held-messages.js';
import { addFormats, i18nOptions, rethrowInitError } from './i18n-options.js';
import { spokenLanguageOf } from './spoken-language.js';

/**
 * Creates an isolated, synchronously initialized translator for one renderer tree, in a language
 * whose messages are loaded.
 */
export function createI18n(tag: string = DEFAULT_LANGUAGE): i18n {
    const language = spokenLanguageOf(tag);
    const instance = createInstance();
    const options = i18nOptions({
        defaultNS: DEFAULT_NAMESPACE,
        language,
        messages: requireMessages(language),
    });

    void instance.use(initReactI18next).init(options, rethrowInitError);
    addFormats(instance);

    return instance;
}
