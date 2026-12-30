import { createInstance, type i18n, type ResourceLanguage } from 'i18next';

import { DEFAULT_LANGUAGE, type Language } from './generated/resources.js';
import { heldMessages, readLanguage, requireMessages } from './held-messages.js';
import { addFormats, i18nOptions, rethrowInitError } from './i18n-options.js';
import { spokenLanguageOf } from './spoken-language.js';

function plainI18n(language: Language, messages: ResourceLanguage): i18n {
    const instance = createInstance();

    void instance.init(i18nOptions({ defaultNS: 'menu', language, messages }), rethrowInitError);
    addFormats(instance);

    return instance;
}

/**
 * A translator for the places that are not a renderer tree: the menu of the main process is
 * the first one. Same keys, no React — the instance is initialized synchronously and ready to
 * answer the moment it is created, in a language whose messages are loaded.
 */
export function createPlainI18n(tag: string = DEFAULT_LANGUAGE): i18n {
    const language = spokenLanguageOf(tag);

    return plainI18n(language, requireMessages(language));
}

/** The same translator for one thing said in a language nobody holds: it keeps nothing. */
export async function loadPlainI18n(tag: string): Promise<i18n> {
    const language = spokenLanguageOf(tag);

    return plainI18n(language, heldMessages(language) ?? (await readLanguage(language)));
}
