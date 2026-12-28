import { describe, expect, it } from 'vitest';

import { soleTextFault, textFault } from '../../src/index.js';

describe('where a text stops being readable', () => {
    it.each([
        ['JSON', '{"a": [1, 2]}'],
        ['JSON behind a byte order mark', '\uFEFF{"a": 1}'],
        ['JSON with a trailing comma, which YAML reads', '[1,]'],
        ['YAML', 'a: 1\nb:\n  - c\n'],
        ['YAML that opens with a bracket', '{a: 1, b: [2]}'],
        ['nothing at all', ''],
        ['one word', 'hello'],
    ])('finds no fault in %s', (_, text) => {
        expect(textFault(text)).toBeUndefined();
    });

    it.each([
        ['inside a list', '{\n  "a": [1,\n  2', 3],
        ['inside a string', '{\n"a": "abc', 2],
        ['after a comma', '{"a": 1,', 1],
        ['after a colon', '{"a":\n', 1],
        ['inside a word', '{"a": tru', 1],
        ['inside a number', '{"a": 1.', 1],
        ['before the last brace, with blank lines behind', '{\n"a": 1\n\n\n', 2],
        ['after the first brace', '  \n{', 2],
    ])('says a JSON cut %s ends there', (_, text, line) => {
        expect(textFault(text)).toEqual({ syntax: 'json', cut: true, line });
    });

    it.each([
        ['a missing comma', '{\n  "a": 1\n  "b": 2\n}', 3],
        ['a missing colon', '{"a" 1}', 1],
        ['a brace too many', '{\n"a": 1}}', 2],
        ['a line break inside a string', '{"a": "x\ny: z",\n}}', 1],
    ])('says on which line a JSON has %s', (_, text, line) => {
        expect(textFault(text)).toEqual({ syntax: 'json', cut: false, line });
    });

    it('says a YAML that ends in the middle of a quote is cut', () => {
        expect(textFault('a: 1\nb: "abc\n')).toEqual({ syntax: 'yaml', cut: true, line: 2 });
    });

    it.each([
        ['a bad indent', 'a:\n  b: 1\n c: 2\n', 3],
        ['a second document', 'a: 1\n---\nb: 2\n', 2],
    ])('says on which line a YAML has %s', (_, text, line) => {
        expect(textFault(text)).toMatchObject({ syntax: 'yaml', cut: false, line });
    });
});

describe('where the one text of a document stops being readable', () => {
    const broken = { path: 'a.json', text: '{"a": 1,' };

    it('tells it of a document of one file', () => {
        expect(soleTextFault([broken])).toEqual({ syntax: 'json', cut: true, line: 1 });
    });

    it('says nothing of a folder, nor of no file at all', () => {
        expect(soleTextFault([broken, broken])).toBeUndefined();
        expect(soleTextFault([])).toBeUndefined();
    });
});
