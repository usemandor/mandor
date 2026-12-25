import { createPlainI18n, type Language } from '@mandor/i18n';

/** The name a copy of what is called `name` takes. */
export type CopyName = (name: string) => string;

/**
 * The names of the copies of one document: «name (copy)», or the first «name (copy 2)»… that is
 * free, in the language of the window. A name asked for again answers the same, so a plan put
 * together twice says the same, and every name given is taken from then on.
 */
export function createCopyNames(taken: Set<string>, language: Language): CopyName {
    const t = createPlainI18n(language).t;
    const given = new Map<string, string>();

    return (name) => {
        const before = given.get(name);

        if (before !== undefined) {
            return before;
        }

        let chosen = t('import:copyName', { name });

        for (let number = 2; taken.has(chosen); number += 1) {
            chosen = t('import:copyNameNumbered', { name, number });
        }

        taken.add(chosen);
        given.set(name, chosen);

        return chosen;
    };
}
