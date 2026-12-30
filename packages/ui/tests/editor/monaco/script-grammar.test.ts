import { editor, languages } from 'monaco-editor/editor/editor.api.js';
import { language as javascript } from 'monaco-editor/languages/definitions/javascript/javascript.js';
import { describe, expect, it } from 'vitest';

import { scriptGrammar } from '../../../src/editor/monaco/script-grammar.js';
import '../../../src/editor/monaco/monaco-setup.js';

const LANGUAGE = 'script-grammar-under-test';

languages.register({ id: LANGUAGE });
languages.setMonarchTokensProvider(LANGUAGE, scriptGrammar(javascript));

/** Each piece of the line with what it was read as, blanks left out. */
function read(text: string, language = LANGUAGE): [string, string][] {
    const line = editor.tokenize(text, language)[0] ?? [];

    return line
        .map((token, index): [string, string] => [
            text.slice(token.offset, line[index + 1]?.offset).trim(),
            token.type.replace(/\.js$/, ''),
        ])
        .filter(([piece]) => piece !== '');
}

/** What the word at its first standing on its own was read as. */
function typeOf(word: string, text: string): string | undefined {
    return read(text).find(([piece]) => piece === word)?.[1];
}

describe('the names of a script', () => {
    it('tells a call, a property and a constant from any other name', () => {
        expect(read('const id = a.b(c.d, E);')).toEqual([
            ['const', 'keyword'],
            ['id', 'constant'],
            ['=', 'operator'],
            ['a', 'identifier'],
            ['.', 'delimiter'],
            ['b', 'function'],
            ['(', 'delimiter.parenthesis'],
            ['c', 'identifier'],
            ['.', 'delimiter'],
            ['d', 'identifier'],
            [',', 'delimiter'],
            ['E', 'constant'],
            [')', 'delimiter.parenthesis'],
            [';', 'delimiter'],
        ]);
    });

    it.each([
        ['from', 'const from = 1;', 'constant'],
        ['from', 'run(from, 2);', 'identifier'],
        ['from', 'return from;', 'identifier'],
        ['of', 'let of = 2;', 'identifier'],
        ['of', 'total = of + 1;', 'identifier'],
        ['of', 'of(1, 2);', 'function'],
        ['get', 'run({ get: 1 });', 'identifier'],
        ['get', 'if (get !== undefined) {}', 'identifier'],
        ['get', 'x = get[0];', 'identifier'],
        ['set', 'return set?.size;', 'identifier'],
        ['set', 'map.set(1);', 'function'],
    ])('reads `%s` as a name in `%s`', (word, text, type) => {
        expect(typeOf(word, text)).toBe(type);
    });

    it.each([
        ['from', "import x from 'y';"],
        ['from', "export * from './y.js';"],
        ['of', 'for (const a of list) {}'],
        ['of', 'for (const a of [1]) {}'],
        ['return', 'return a;'],
        ['await', 'await run();'],
    ])('reads `%s` as a word of the flow in `%s`', (word, text) => {
        expect(typeOf(word, text)).toBe('keyword.flow');
    });

    it.each([
        ['get', 'class A { get value() {} }'],
        ['set', 'class A { set value(v) {} }'],
        ['static', 'class A { static set(v) {} }'],
        ['async', 'run(async (x) => x);'],
        ['=>', 'run(async (x) => x);'],
        ['function', 'function run() {}'],
    ])('reads `%s` as a word that declares in `%s`', (word, text) => {
        expect(typeOf(word, text)).toBe('keyword');
    });

    it.each([
        ['true', 'run(true);'],
        ['null', 'x = null;'],
        ['undefined', 'return undefined;'],
    ])('reads `%s` as a value the language names in `%s`', (word, text) => {
        expect(typeOf(word, text)).toBe('constant.language');
    });
});

describe('the inside of a template', () => {
    it('reads the code of `${…}` as code and goes back to the text after it', () => {
        expect(read("`a ${make(x.y, 'z')} b`")).toEqual([
            ['`a', 'string'],
            ['${', 'delimiter.bracket'],
            ['make', 'function'],
            ['(', 'delimiter.parenthesis'],
            ['x', 'identifier'],
            ['.', 'delimiter'],
            ['y', 'identifier'],
            [',', 'delimiter'],
            ["'z'", 'string'],
            [')', 'delimiter.parenthesis'],
            ['}', 'delimiter.bracket'],
            ['b`', 'string'],
        ]);
    });

    it('keeps a brace of the code from closing it', () => {
        expect(read('`${ { of: 1 }.of } $` + get;').slice(-4)).toEqual([
            ['$`', 'string'],
            ['+', 'operator'],
            ['get', 'identifier'],
            [';', 'delimiter'],
        ]);
    });

    it('reads a `$` that opens nothing as text of the template', () => {
        expect(read('`$5 and $`')).toEqual([['`$5 and $`', 'string']]);
    });
});

describe('the grammar of JavaScript that is only read', () => {
    it('is the one of scripts, once a document asks for it', async () => {
        await editor.colorize('a', 'javascript', {});

        expect(read('fetch(url);', 'javascript')[0]).toEqual(['fetch', 'function']);
    });

    /** A fence finds its language by name, and no other language may answer to JavaScript. */
    it('colours a fenced block of javascript in a doc with no script open', async () => {
        const fence = ['```javascript', 'fetch(url);', '```'].join('\n');

        await expect
            .poll(() => editor.tokenize(fence, 'markdown')[1]?.[0]?.type)
            .toBe('function.js');
    });
});
