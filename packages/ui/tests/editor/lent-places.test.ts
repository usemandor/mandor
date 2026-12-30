import { describe, expect, it } from 'vitest';

import {
    columnsOf,
    indentUnit,
    lentPlaces,
    lineAt,
    lineStarts,
} from '../../src/editor/lent-places.js';
import { lentCalls } from '../support/lent-fake.js';

function placesOf(text: string, tabSize = 4) {
    return lentPlaces(text, lentCalls(text), tabSize);
}

describe('where the lent text of a call goes', () => {
    it('splits a call written on one line into its opening, what it says and its closing', () => {
        const [place] = placesOf('{\n  "client": { "$ref": "Client" },\n  "n": 1\n}');

        expect(place).toMatchObject({ arrowLine: 2, line: 2, indent: 4, outdent: 2, whole: false });
        expect(place?.split).toEqual({
            cut: 13,
            body: '"$ref": "Client"',
            bodyAt: 14,
            closing: '},',
        });
    });

    it('leaves a call written in three lines as it is', () => {
        const [place] = placesOf('{\n  "client": {\n    "$ref": "Client"\n  }\n}');

        expect(place).toMatchObject({ arrowLine: 2, line: 3, indent: 4, split: null });
    });

    it('splits only the tail when the closing brace follows the call', () => {
        const [place] = placesOf('{\n  "client": {\n    "$ref": "Client" }\n}');

        expect(place?.split).toEqual({ cut: 21, body: null, bodyAt: 21, closing: '}' });
    });

    it('splits the opening alone when the rest of the object is written below', () => {
        const [place] = placesOf('{\n  "client": { "$ref": "Client",\n    "title": "c"\n  }\n}');

        expect(place?.split).toMatchObject({ body: '"$ref": "Client",', closing: null });
    });

    it('splits no opening when another member follows on the line', () => {
        const [place] = placesOf('{\n  "a": { "$ref": "Client", "title": "c"\n  }\n}');

        expect(place?.split).toBeNull();
    });

    it('says a document that is one call and nothing else is whole', () => {
        expect(placesOf('{"$ref": "Client"}')[0]?.whole).toBe(true);
        expect(placesOf('{"$ref": "Client", "title": "c"}')[0]?.whole).toBe(false);
    });

    it('splits no line that calls twice', () => {
        const places = placesOf('{"anyOf": [{"$ref": "Money"}, {"$ref": "Node"}]}');

        expect(places.map((place) => place.split)).toEqual([null, null]);
        expect(places.map((place) => place.name)).toEqual(['Money', 'Node']);
    });

    it('keys a call by where its object stands', () => {
        const [place] = placesOf('{"properties": {"a": {"$ref": "Money"}}}');

        expect(place?.key).toBe('properties/a:Money');
    });

    it('passes over a name that is no `$ref` and a text that is no JSON', () => {
        const call = { from: 6, name: 'x', to: 9 };

        expect(lentPlaces('{"a": "x"}', [call], 2)).toEqual([]);
        expect(lentPlaces('', [], 2)).toEqual([]);
    });
});

describe('the measures of a written text', () => {
    it('reads its own step, whatever the editor writes with', () => {
        expect(indentUnit('{\n  "a": {\n    "b": 1\n  }\n}', 4)).toBe(2);
        expect(indentUnit('{}', 4)).toBe(4);
    });

    it('counts a tab up to the next stop', () => {
        expect(columnsOf('  \tab', 4)).toBe(6);
    });

    it('finds the line of an offset', () => {
        const starts = lineStarts('ab\ncd\n');

        expect([0, 2, 3, 6].map((offset) => lineAt(starts, offset))).toEqual([0, 0, 1, 2]);
    });
});
