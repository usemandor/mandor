import { INTERFACE_LANGUAGES, type InterfaceLanguage } from './interface-languages.js';

/** What the app speaks when nothing asked for is spoken. */
const FALLBACK = 'en';

/** The tag read with its script filled in, or nothing for a text that is not a tag. */
function localeOf(tag: string): Intl.Locale | undefined {
    try {
        return new Intl.Locale(tag).maximize();
    } catch {
        return undefined;
    }
}

/**
 * The code that answers one tag, or nothing when the app does not speak it. Chinese is shipped in
 * the simplified script alone: whoever reads the traditional one is answered in English.
 */
function codeFor(tag: string, languages: readonly InterfaceLanguage[]): string | undefined {
    const locale = localeOf(tag);

    if (locale?.language === 'zh' && locale.script === 'Hant') {
        return FALLBACK;
    }

    return languages.find(({ code }) => code === locale?.language)?.code;
}

/** The language of the interface for the tags a system or a page asks for, most wanted first. */
export function interfaceLanguageOf(
    tags: readonly string[],
    languages: readonly InterfaceLanguage[] = INTERFACE_LANGUAGES,
): string {
    const codes = tags.map((tag) => codeFor(tag, languages));

    return codes.find((code) => code !== undefined) ?? FALLBACK;
}
