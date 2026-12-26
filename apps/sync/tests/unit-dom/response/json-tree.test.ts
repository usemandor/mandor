import { describe, expect, it } from 'vitest';

import {
    containerMark,
    entriesOf,
    jsonLines,
    openAfter,
    parsedJson,
    scalarKindOf,
    scalarText,
} from '../../../src/renderer/response/lib/json-tree.js';

describe('json-tree', () => {
    it('parses a JSON text and answers undefined for one that is not', () => {
        expect(parsedJson('{"a":1}')).toEqual({ value: { a: 1 } });
        expect(parsedJson('null')).toEqual({ value: null });
        expect(parsedJson('{oops')).toBeUndefined();
    });

    it('opens an object by its names, an array by its indices, and a scalar into nothing', () => {
        expect(entriesOf({ a: 1, b: [2] })).toEqual([
            { key: 'a', value: 1 },
            { key: 'b', value: [2] },
        ]);
        expect(entriesOf(['x'])).toEqual([{ key: '0', value: 'x' }]);
        expect(entriesOf('x')).toBeNull();
        expect(entriesOf(null)).toBeNull();
    });

    it('sums a container up by its brackets and how many it holds', () => {
        expect(containerMark([1, 2, 3])).toBe('[3]');
        expect(containerMark({ a: 1 })).toBe('{1}');
    });

    it('tells what a scalar is and how it reads', () => {
        expect(scalarKindOf(true)).toBe('boolean');
        expect(scalarKindOf(4)).toBe('number');
        expect(scalarKindOf('t')).toBe('string');
        expect(scalarKindOf(null)).toBe('null');
        expect(scalarText('text')).toBe('text');
        expect(scalarText(4)).toBe('4');
        expect(scalarText(null)).toBe('null');
    });

    it('walks only the lines that are open, each a step deeper than its own', () => {
        const document = { a: { b: [1] }, c: 2 };

        expect(jsonLines(document, new Set()).map(({ id, level }) => [id, level])).toEqual([
            ['/a', 1],
            ['/c', 1],
        ]);
        expect(
            jsonLines(document, new Set(['/a', '/a/b'])).map(({ expanded, id, level }) => [
                id,
                level,
                expanded,
            ]),
        ).toEqual([
            ['/a', 1, true],
            ['/a/b', 2, true],
            ['/a/b/0', 3, undefined],
            ['/c', 1, undefined],
        ]);
    });

    it('keeps apart a name that holds a slash from two names', () => {
        const ids = jsonLines({ 'a/b': 1, a: { b: 2 } }, new Set(['/a'])).map(({ id }) => id);

        expect(ids).toEqual(['/a~1b', '/a', '/a/b']);
    });

    it('opens and folds one line, leaving the rest as they were', () => {
        const open = new Set(['/a']);

        expect([...openAfter(open, '/b', true)]).toEqual(['/a', '/b']);
        expect([...openAfter(open, '/a', false)]).toEqual([]);
        expect([...open]).toEqual(['/a']);
    });

    it('shows every number as the document wrote it', () => {
        const document = parsedJson('[12345678901234567890,9007199254740993,1.10,1e400,-0]');
        const lines = jsonLines(document?.value, new Set());

        expect(lines.map((line) => scalarText(line.value))).toEqual([
            '12345678901234567890',
            '9007199254740993',
            '1.10',
            '1e400',
            '-0',
        ]);
        expect(lines.map((line) => scalarKindOf(line.value))).toEqual(Array(5).fill('number'));
    });
});

describe('the order of the names of an object', () => {
    /** An engine lists the names that are numbers first: the document did not. */
    it('is the one of the document, numbers among them, with the last of a repeated name', () => {
        const text = '{"b":1,"30":2,"4":3,"0":{"9":1,"a":"9:","1":2},"4":5,"c":["7"]}';
        const lines = jsonLines(parsedJson(text)?.value, new Set(['/0']));

        expect(lines.map((line) => [line.id, line.key])).toEqual([
            ['/b', 'b'],
            ['/30', '30'],
            ['/4', '4'],
            ['/0', '0'],
            ['/0/9', '9'],
            ['/0/a', 'a'],
            ['/0/1', '1'],
            ['/c', 'c'],
        ]);
        expect(scalarText(lines[2]?.value)).toBe('5');
        expect(scalarText(lines[5]?.value)).toBe('9:');
    });

    /** Only an object the engine would list otherwise is read the slower way. */
    it.each([
        ['{"3":0,"20":0,"b":0}', ['3', '20', 'b']],
        ['{"2":{"b":0,"1":0},"3":0}', ['2', '3']],
        ['{"20":0,"3":0}', ['20', '3']],
        ['{"4294967295":0,"7":0}', ['4294967295', '7']],
        ['[{"1":0,"a":0},{"2":0}]', ['0', '1']],
    ])('lists %s as it was written', (text, names) => {
        const document = parsedJson(text)?.value;

        expect(entriesOf(document)?.map((entry) => entry.key)).toEqual(names);
    });
});
