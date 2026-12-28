import { describe, expect, it } from 'vitest';

import { parametersOf } from '../../../src/openapi/import/map-parameters.js';

const TEXT = { type: 'string' };
const TEXTS = { type: 'array', items: TEXT };
const OBJECT = { type: 'object' };
const LIST = ['blue', 'black', 'brown'];
const COLOURS = { R: 100, G: 200 };

function sent(parameter: Record<string, unknown>) {
    const rows = parametersOf(
        {},
        { parameters: [{ name: 'color', in: 'path', required: true, ...parameter }] },
    );

    return rows.map(({ value }) => value);
}

/** The schema a parameter giving such an example declares. */
function schemaOf(example: unknown) {
    if (Array.isArray(example)) {
        return TEXTS;
    }

    return typeof example === 'string' ? TEXT : OBJECT;
}

describe('a path parameter of the label and matrix styles', () => {
    it.each([
        ['label', false, 'blue', '.blue'],
        ['label', false, LIST, '.blue,black,brown'],
        ['label', true, LIST, '.blue.black.brown'],
        ['label', false, COLOURS, '.R,100,G,200'],
        ['label', true, COLOURS, '.R=100.G=200'],
        ['matrix', false, 'blue', ';color=blue'],
        ['matrix', false, '', ';color'],
        ['matrix', false, LIST, ';color=blue,black,brown'],
        ['matrix', true, LIST, ';color=blue;color=black;color=brown'],
        ['matrix', false, COLOURS, ';color=R,100,G,200'],
        ['matrix', true, COLOURS, ';R=100;G=200'],
    ])('is written as %s with explode %s says', (style, explode, example, row) => {
        const schema = schemaOf(example);

        expect(sent({ style, explode, schema, example })).toEqual([row]);
    });

    it('does not explode when the document does not say', () => {
        expect(sent({ style: 'matrix', schema: TEXTS, example: LIST })).toEqual([
            ';color=blue,black,brown',
        ]);
    });

    it.each(['label', 'matrix'])(
        'leaves a %s one with no value, or an empty list, empty',
        (style) => {
            expect(sent({ style, schema: TEXT })).toEqual(['']);
            expect(sent({ style, schema: TEXTS, example: [] })).toEqual(['']);
        },
    );

    it('is what a parameter with no style is not, and neither is one of another place', () => {
        expect(sent({ schema: TEXT, example: 'blue' })).toEqual(['blue']);
        expect(sent({ in: 'header', style: 'matrix', schema: TEXT, example: 'blue' })).toEqual([
            'blue',
        ]);
    });
});
