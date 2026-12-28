import { describe, expect, it } from 'vitest';

import { namedRefSpans } from '../../src/named-schemas/name-spans.js';

function written(text: string): string[] {
    return namedRefSpans(text).map(({ from, to }) => text.slice(from, to));
}

describe('where a schema writes the name of another', () => {
    it('gives the stretch of each name, quotes included', () => {
        const text = `{
            // the price
            "properties": { "price": { "$ref": "Money" } },
            "discriminator": { "mapping": { "card": "Card" } },
        }`;

        expect(namedRefSpans(text).map(({ name }) => name)).toEqual(['Money', 'Card']);
        expect(written(text)).toEqual(['"Money"', '"Card"']);
    });

    it('gives nothing for a schema that calls nothing, or for no schema', () => {
        expect(namedRefSpans('{"type": "object"}')).toEqual([]);
        expect(namedRefSpans('{"$ref": "#/$defs/own"}')).toEqual([]);
        expect(namedRefSpans('')).toEqual([]);
    });

    it('leaves out a name its path no longer reaches, as under a key written twice', () => {
        expect(namedRefSpans('{"items": 1, "items": {"$ref": "Money"}}')).toEqual([]);
    });
});
