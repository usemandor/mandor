import { describe, expect, it } from 'vitest';

import { lentPlaces } from '../../src/editor/lent-places.js';
import { lentRows, zoneRows, type LentContext, type LentRow } from '../../src/editor/lent-rows.js';
import { lentCalls, lentContextOf } from '../support/lent-fake.js';

const ONE_LINE = '{\n  "client": { "$ref": "Client" }\n}';

function placeOf(text: string) {
    const [place] = lentPlaces(text, lentCalls(text), 2);

    if (place === undefined) {
        throw new Error('nothing calls');
    }

    return place;
}

function rowsOf(text: string, context: LentContext = lentContextOf()) {
    const place = placeOf(text);

    return lentRows(place, { indent: place.indent, guides: [place.indent] }, context);
}

function written(rows: readonly LentRow[]): string[] {
    return rows.map((row) => ('text' in row ? `${' '.repeat(row.indent)}${row.text}` : row.kind));
}

describe('the rows a call lends', () => {
    it('are the lines of the text, one step in from the object that calls', () => {
        expect(written(rowsOf(ONE_LINE))).toEqual([
            '    "type": "object",',
            '    "properties": {',
            '      "home": { "$ref": "Address" }',
            '    }',
        ]);
    });

    it('offer the arrow of a call inside, closed until asked', () => {
        const [, , home] = rowsOf(ONE_LINE);

        expect(home).toMatchObject({
            toggle: { key: 'client:Client>properties/home:Address', name: 'Address', open: false },
        });
    });

    it('open a call inside under its own line, between its braces', () => {
        const context = lentContextOf(['client:Client>properties/home:Address']);

        expect(written(rowsOf(ONE_LINE, context)).slice(2, 7)).toEqual([
            '      "home": {',
            '        "$ref": "Address"',
            '        "type": "object",',
            '        "properties": {',
            '          "city": { "type": "string" }',
        ]);
        expect(written(rowsOf(ONE_LINE, context))).toContain('      }');
    });

    it('do not follow a text that calls itself until asked', () => {
        const text = '{"a": {"$ref": "Node"}}';

        expect(rowsOf(text)).toHaveLength(4);
        expect(rowsOf(text, lentContextOf(['a:Node>properties/child:Node']))).toHaveLength(10);
    });

    it('cut a long text and count what is left, until all of it is asked for', () => {
        const rows = rowsOf('{"a": {"$ref": "Long"}}');
        const whole = rowsOf(
            '{"a": {"$ref": "Long"}}',
            lentContextOf([], { showsAll: () => true }),
        );

        expect(rows).toHaveLength(13);
        expect(rows.at(-1)).toMatchObject({ kind: 'more', key: 'a:Long', count: 8 });
        expect(whole).toHaveLength(20);
    });

    it('are none while the text is not there', () => {
        expect(rowsOf(ONE_LINE, lentContextOf([], { textOf: () => undefined }))).toEqual([]);
    });
});

describe('the rows under a written line', () => {
    it('paint the rest of a split line around the lent text', () => {
        const rows = zoneRows(placeOf(ONE_LINE), 2, false, lentContextOf());

        expect(written(rows).at(0)).toBe('    "$ref": "Client"');
        expect(written(rows).at(-1)).toBe('  }');
        expect(rows[0]).toMatchObject({
            lent: false,
            links: [{ name: 'Client', from: 8, to: 16 }],
        });
    });

    it('keep the same height while the line shows as written', () => {
        const hidden = zoneRows(placeOf(ONE_LINE), 2, false, lentContextOf());
        const shown = zoneRows(placeOf(ONE_LINE), 2, true, lentContextOf());

        expect(shown).toHaveLength(hidden.length);
        expect([shown[0]?.kind, shown.at(-1)?.kind]).toEqual(['blank', 'blank']);
    });

    it('are the lent text alone for a call with lines of its own', () => {
        const text = '{\n  "client": {\n    "$ref": "Client"\n  }\n}';

        expect(zoneRows(placeOf(text), 0, false, lentContextOf())).toHaveLength(4);
    });
});
