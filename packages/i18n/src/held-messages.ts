import type { ResourceLanguage } from 'i18next';

import { LOCALE_LOADERS, type Language } from './generated/resources.js';

/**
 * The messages of the languages this process is reading: one, but for the moment a language is
 * changed. The others are text in their chunks until somebody picks them.
 */
const held = new Map<Language, ResourceLanguage>();

/** A fresh copy of the messages of a language, which whoever asked keeps or lets go. */
export async function readLanguage(language: Language): Promise<ResourceLanguage> {
    const chunk = await LOCALE_LOADERS[language]();

    return chunk.readMessages() as ResourceLanguage;
}

/** Holds the messages of a language, so a translator of it can be made without waiting. */
export async function loadMessages(language: Language): Promise<void> {
    if (!held.has(language)) {
        held.set(language, await readLanguage(language));
    }
}

/** Lets go of every language but the one being read. */
export function releaseOtherMessages(kept: Language): void {
    for (const language of held.keys()) {
        if (language !== kept) {
            held.delete(language);
        }
    }
}

export function heldMessages(language: Language): ResourceLanguage | undefined {
    return held.get(language);
}

/** The messages of a language already loaded: whoever draws it loads it before. */
export function requireMessages(language: Language): ResourceLanguage {
    const messages = held.get(language);

    if (messages === undefined) {
        throw new Error(`the messages of "${language}" are not loaded`);
    }

    return messages;
}
