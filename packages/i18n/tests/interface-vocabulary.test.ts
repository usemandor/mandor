import { describe, expect, it } from 'vitest';

import { LANGUAGE_CODES } from '../src/generated/resources.js';
import { readLanguage } from '../src/held-messages.js';
import { INTERFACE_VOCABULARY } from './support/interface-vocabulary.js';

/** No string of the interface leaks a path of this machine: a drive is one letter, `grpcs://` is not. */
const ABSOLUTE_PATH = /\b[A-Za-z]:[\\/]|\/(Users|home|var|tmp|etc)\//;

/**
 * A text that ends in dots reads as one the screen cut. Only a list that goes on may, and the
 * comma or the colon before its last word tells it from an order or a wait.
 */
const TRAILING_DOTS = /^[^,:、，：]*(?:…|\.\.\.)$/u;

function stringsOf(value: unknown, at: string): [string, string][] {
    if (typeof value === 'string') {
        return [[at, value]];
    }

    if (typeof value === 'object' && value !== null) {
        return Object.entries(value).flatMap(([key, inner]) => stringsOf(inner, `${at}.${key}`));
    }

    return [];
}

const SAID = (
    await Promise.all(LANGUAGE_CODES.map(async (code) => stringsOf(await readLanguage(code), code)))
).flat();

function offenders(matching: RegExp): string[] {
    return SAID.filter(([, text]) => matching.test(text)).map(([at, text]) => `${at}: ${text}`);
}

describe('the interface vocabulary', () => {
    it('never names the version control underneath', () => {
        expect(offenders(INTERFACE_VOCABULARY)).toEqual([]);
    });

    it.each([
        ['en', 'Push it to the remote'],
        ['es', 'Se guarda en el repositorio'],
        ['zh', '保存到仓库'],
        ['hi', 'ब्रांच बदलें'],
        ['hi', 'रिपॉज़िटरी'],
        ['pt', 'Salvo no repositório'],
        ['fr', 'Changer de branche'],
        ['de', 'Im Repository gespeichert'],
        ['ja', 'ブランチを切り替える'],
        ['ru', 'Сохранено в репозитории'],
        ['ru', 'Выберите ветку'],
        ['ko', '커밋을 되돌리기'],
    ])('knows the words of version control in %s: %s', (_language, sentence) => {
        expect(sentence).toMatch(INTERFACE_VOCABULARY);
    });

    it.each([
        ['en', 'Origins'],
        ['de', 'Zweig'],
        ['ru', 'гитара'],
        ['zh', '提交表单'],
        ['ja', 'プルダウン'],
    ])('leaves an ordinary word of %s alone: %s', (_language, sentence) => {
        expect(sentence).not.toMatch(INTERFACE_VOCABULARY);
    });

    it('asks to add in one word of Spanish: «agregar»', () => {
        const said = SAID.filter(([at]) => at.startsWith('es.'));

        expect(said.filter(([, text]) => /añad/iu.test(text))).toEqual([]);
    });

    it('never shows an absolute path of the machine', () => {
        expect(offenders(ABSOLUTE_PATH)).toEqual([]);
        expect('In C:\\Users').toMatch(ABSOLUTE_PATH);
    });

    it('leaves the dots at the end of a text to the screen that cuts it', () => {
        expect(offenders(TRAILING_DOTS)).toEqual([]);
        expect('Export…').toMatch(TRAILING_DOTS);
        expect('status, header, body…').not.toMatch(TRAILING_DOTS);
    });
});
