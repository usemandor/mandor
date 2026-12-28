import { describe, expect, it } from 'vitest';

import { withRefRenamed } from '../../src/named-schemas/renamed-refs.js';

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
