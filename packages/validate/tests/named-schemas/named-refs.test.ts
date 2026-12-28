import { describe, expect, it } from 'vitest';

import { namedRefsIn } from '../../src/named-schemas/named-refs.js';

describe('the names a schema calls', () => {
    it('lists each one once, however deep it is written', () => {
        const text = `{
            "properties": { "a": { "$ref": "Cliente" }, "b": { "items": { "$ref": "Linea" } } },
            "allOf": [{ "$ref": "Cliente" }, { "$ref": "#/$defs/x" }],
            "$defs": { "x": { "$ref": "Pedido.v2" } }
        }`;

        expect(namedRefsIn(text).toSorted()).toEqual(['Cliente', 'Linea', 'Pedido.v2']);
    });

    it('reads a schema half written', () => {
        expect(namedRefsIn('{"items": {"$ref": "Linea"}, "type": }')).toEqual(['Linea']);
    });

    it.each([
        'a1b2c3',
        '{"type": "object"}',
        '{"const": {"$ref": "Cliente"}}',
        '{"$ref": "./cliente.json"}',
        '{"$ref": "https://example.com/c"}',
    ])('calls nothing in %s', (text) => {
        expect(namedRefsIn(text)).toEqual([]);
    });
});
