import { describe, expect, it } from 'vitest';

import { knownBy, quotedByPages, quotedIn, textsOf } from './support/quoted-names.mjs';

/** What a page may set in bold without the window saying it, and why it is not one of its texts. */
const NOT_OURS = {
    en: {
        'a sign drawn on a button': ['+'],
        'a method of HTTP': ['GET', 'POST'],
        'the origin that is on the computer, which is never translated': ['Local'],
        'a dialog of the operating system': [
            'More info',
            'Run anyway',
            'System Settings → Privacy & Security',
        ],
        'a word the text stresses, not a control': [
            'Dynamic',
            'Folders',
            'Origin',
            'Secret values',
            'origin',
        ],
    },
    es: {
        'a sign drawn on a button': ['+'],
        'a method of HTTP': ['GET', 'POST'],
        'the origin that is on the computer, which is never translated': ['Local'],
        'a dialog of the operating system': [
            'Más información',
            'Ejecutar de todas formas',
            'Configuración del Sistema → Privacidad y seguridad',
        ],
        'a word the text stresses, not a control': [
            'Dinámicas',
            'Origen',
            'carpetas',
            'origen',
            'valores secretos',
        ],
        'the window in English, before its language is changed': ['Language', 'Settings'],
    },
};

const LANGUAGES = Object.keys(NOT_OURS);

describe('the names the pages of the apps quote', () => {
    it.each(LANGUAGES)('are texts the window shows, in %s', async (language) => {
        const known = knownBy(await textsOf(language));
        const allowed = new Set(Object.values(NOT_OURS[language]).flat());
        const quoted = await quotedByPages(language);

        const stale = quoted
            .filter(({ name }) => !known(name) && !allowed.has(name))
            .map(({ name, page }) => `${page}: ${name}`);

        expect(quoted.length).toBeGreaterThan(100);
        expect(stale).toEqual([]);
    });

    it.each(LANGUAGES)('excuses no name that no page quotes, in %s', async (language) => {
        const quoted = new Set((await quotedByPages(language)).map(({ name }) => name));

        expect(
            Object.values(NOT_OURS[language])
                .flat()
                .filter((name) => !quoted.has(name)),
        ).toEqual([]);
    });
});

describe('reading a quoted name', () => {
    const known = knownBy([
        'Runs {{name}}',
        'Use {{name}}’s',
        'Inherited ({{count, number}})',
        '{{name}} (default)',
        'Add, then open it',
    ]);

    it('knows a text by what stands before its value', () => {
        expect(['Runs', 'Inherited', 'Add'].filter((name) => !known(name))).toEqual([]);
    });

    it('knows a text with its value filled in', () => {
        expect(known('Use Sam’s')).toBe(true);
    });

    it('does not take a name the window never says', () => {
        expect(known('Keep mine')).toBe(false);
        expect(known('Default:')).toBe(false);
    });

    it('takes bold text without its inner tags and line breaks', () => {
        expect(quotedIn('<p><strong>Keep\n    <code>mine</code></strong></p>')).toEqual([
            'Keep mine',
        ]);
    });
});
