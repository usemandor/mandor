import { describe, expect, it } from 'vitest';

import { namedRefsIn } from '../../src/named-schemas/named-refs.js';
import { withRefRenamed, withRefsRenamed } from '../../src/named-schemas/renamed-refs.js';

describe('renaming a name a schema calls', () => {
    it('changes every use of it and leaves the rest of the text as written', () => {
        const text = `{
    // the buyer
    "properties": {"a": {"$ref":"Cliente"}, "b": { "$ref" : "Cliente" },},
    "items": { "$ref": "Linea" },
    "const": { "$ref": "Cliente" }
}`;

        expect(withRefRenamed(text, 'Cliente', 'Comprador')).toBe(
            text
                .replace('"$ref":"Cliente"', '"$ref":"Comprador"')
                .replace('"$ref" : "Cliente"', '"$ref" : "Comprador"'),
        );
    });

    it.each(['{"$ref": "Linea"}', '{"$ref": "#/$defs/Cliente"}', 'Cliente'])(
        'hands back %s as it was',
        (text) => {
            expect(withRefRenamed(text, 'Cliente', 'Comprador')).toBe(text);
        },
    );
});

describe('renaming several names at once', () => {
    it('gives each use its new name once, though one takes the name another leaves', () => {
        const text = '{"anyOf": [{"$ref": "A"}, {"$ref": "A-2"}, {"$ref": "B"}]}';
        const names = new Map([
            ['A', 'A-2'],
            ['A-2', 'A-3'],
        ]);

        expect(withRefsRenamed(text, names)).toBe(
            '{"anyOf": [{"$ref": "A-2"}, {"$ref": "A-3"}, {"$ref": "B"}]}',
        );
    });
});

describe('a discriminator that maps by name', () => {
    const text =
        '{"discriminator": {"propertyName": "kind", "mapping": {"dog": "Dog", "cat": "#/x"}}}';

    it('calls the schema it names', () => {
        expect(namedRefsIn(text)).toEqual(['Dog']);
    });

    it('follows it to its new name', () => {
        expect(withRefRenamed(text, 'Dog', 'Hound')).toBe(text.replace('"Dog"', '"Hound"'));
    });
});
