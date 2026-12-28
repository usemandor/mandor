import { describe, expect, it } from 'vitest';

import { namePlaceAt } from '../../src/named-schemas/name-place.js';

/** The name replaced where `|` stands, or nothing. */
function at(marked: string): string | undefined {
    const offset = marked.indexOf('|');
    const text = marked.slice(0, offset) + marked.slice(offset + 1);
    const place = namePlaceAt(text, offset);

    return place === undefined ? undefined : text.slice(place.from, place.to);
}

describe('where a name of another schema is being written', () => {
    it('is inside the quotes of a `$ref`, whole or half written', () => {
        expect(at('{"$ref": "|"}')).toBe('');
        expect(at('{"items": {"$ref": "Mo|ney"}}')).toBe('Money');
        expect(at('{"$ref": "Money|"}')).toBe('Money');
        expect(at('{"$ref": "Mo|')).toBe('Mo');
    });

    it('is inside what a discriminator maps to', () => {
        expect(at('{"discriminator": {"mapping": {"card": "Ca|"}}}')).toBe('Ca');
    });

    it('is nowhere else', () => {
        expect(at('{"$r|ef": "Money"}')).toBeUndefined();
        expect(at('{"type": "str|ing"}')).toBeUndefined();
        expect(at('{"mapping": {"card": "Ca|"}}')).toBeUndefined();
        expect(at('{"$ref": |"Money"}')).toBeUndefined();
        expect(at('{"$ref": "Money"|}')).toBeUndefined();
        expect(at('{"$ref": 4|}')).toBeUndefined();
        expect(at('|')).toBeUndefined();
    });
});
