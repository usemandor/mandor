import { sizeNameOf } from '@mandor/schema';
import type { i18n, InitOptions, ResourceLanguage } from 'i18next';

import { LANGUAGE_CODES, NAMESPACES, type Language } from './generated/resources.js';

type TranslatorOptions = {
    /** The namespace a bare key falls in. */
    defaultNS: string;
    language: Language;
    messages: ResourceLanguage;
};

/**
 * What every translator of the app starts from: the messages of its language alone and the same
 * keys, answering synchronously the moment it is created. Every language says every key, so none
 * stands behind another.
 */
export function i18nOptions({ defaultNS, language, messages }: TranslatorOptions): InitOptions {
    return {
        defaultNS,
        fallbackLng: false,
        initAsync: false,
        interpolation: { escapeValue: false },
        lng: language,
        ns: [...NAMESPACES],
        resources: { [language]: messages },
        supportedLngs: [...LANGUAGE_CODES],
    };
}

/** A translator that failed to start is a build that is broken, so it fails where it is made. */
export function rethrowInitError(error: Error | null | undefined): void {
    if (error !== undefined && error !== null) {
        throw error;
    }
}

/** The formats of our texts beyond those of the library: `{{limit, size}}` names a limit. */
export function addFormats({ services }: i18n): void {
    services.formatter?.add('size', (bytes: number) => sizeNameOf(bytes));
}
