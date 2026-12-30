import { describe, expect, it } from 'vitest';

import { knownBy, quotedByPages, quotedIn, textsOf } from './support/quoted-names.mjs';

/** What no language translates. */
const EVERYWHERE = {
    'a sign drawn on a button': ['+'],
    'a method of HTTP': ['GET', 'POST'],
    'the origin that is on the computer, which is never translated': ['Local'],
    'the operating systems': ['Windows', 'macOS', 'Linux'],
};

/** What a page may set in bold without the window saying it, and why it is not one of its texts. */
const NOT_OURS = {
    en: {
        ...EVERYWHERE,
        'a dialog of the operating system': ['More info', 'Run anyway'],
        'the opening words of a point in a list': ['Secrets.', 'Files', 'Folder variables'],
        'a word the text stresses, not a control': ['origin'],
    },
    es: {
        ...EVERYWHERE,
        'a dialog of the operating system': ['Más información', 'Ejecutar de todas formas'],
        'the opening words of a point in a list': ['Secretos.', 'Los scripts'],
        'a word the text stresses, not a control': ['origen'],
    },
    pt: {
        ...EVERYWHERE,
        'a dialog of the operating system': ['Mais informações', 'Executar assim mesmo'],
        'the opening words of a point in a list': ['Segredos.', 'Arquivos'],
        'a word the text stresses, not a control': ['nome do evento', 'origem'],
    },
    fr: {
        ...EVERYWHERE,
        'a dialog of the operating system': ['Informations complémentaires', 'Exécuter quand même'],
        'the opening words of a point in a list': ['Secrets.', 'Les scripts'],
        'a word the text stresses, not a control': [
            'nom de l’événement',
            'origine',
            'variables globales',
        ],
    },
    de: {
        ...EVERYWHERE,
        'a dialog of the operating system': ['Weitere Informationen', 'Trotzdem ausführen'],
        'the opening words of a point in a list': ['Secrets.', 'Dateien', 'Ordnervariablen'],
        'a word the text stresses, not a control': ['Event-Namen', 'Speicherort'],
    },
    ru: {
        ...EVERYWHERE,
        'a dialog of the operating system': ['Подробнее', 'Выполнить в любом случае'],
        'the opening words of a point in a list': ['Секреты.', 'Файлы'],
        'a word the text stresses, not a control': ['имени события', 'Источник'],
    },
    hi: {
        ...EVERYWHERE,
        'a dialog of the operating system': ['More info', 'Run anyway'],
        'the opening words of a point in a list': ['सीक्रेट।', 'फ़ाइलें', 'फ़ोल्डर के वेरिएबल'],
        'a word the text stresses, not a control': ['चलाता है', 'ध्यान दें'],
    },
    zh: {
        ...EVERYWHERE,
        'a dialog of the operating system': ['更多信息', '仍要运行'],
        'the opening words of a point in a list': ['机密。', '文件夹变量'],
        'a word the text stresses, not a control': ['事件名'],
    },
    ja: {
        ...EVERYWHERE,
        'a dialog of the operating system': ['詳細情報', '実行'],
        'the opening words of a point in a list': ['シークレット。', 'フォルダの変数'],
        'a text of the window with its value left out': ['…を実行'],
    },
    ko: {
        ...EVERYWHERE,
        'a dialog of the operating system': ['추가 정보', '실행'],
        'the opening words of a point in a list': ['시크릿.', '폴더 변수'],
        'a word the text stresses, not a control': ['이벤트 이름'],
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
