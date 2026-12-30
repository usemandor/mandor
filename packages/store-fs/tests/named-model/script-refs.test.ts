import { describe, expect, it } from 'vitest';

import { scriptRefsIn } from '../../src/named-model/script-refs.js';

function held(source: string) {
    return { scripts: { onResponse: { source } } };
}

describe('the scripts that write a call to a model', () => {
    it.each([
        'to.have.jsonSchema({ $ref: "Order" })',
        "to.have.jsonSchema({ '$ref': 'Order' })",
        'to.have.jsonSchema({ items: { $ref:`Order` } })',
        'const schema = {}; schema["$ref"] = "Order";',
        'schema.$ref = "Order"',
        'JSON.parse(\'{"$ref": "Order"}\')',
        'JSON.parse("{\\"$ref\\": \\"Order\\"}")',
    ])('are found by the text %s', (source) => {
        expect(scriptRefsIn(held(source), 'Order')).toEqual(['/scripts/onResponse/source']);
    });

    it.each([
        'to.have.jsonSchema({ $ref: "Orders" })',
        'to.have.jsonSchema({ $ref: "#/$defs/Order" })',
        'const Order = "Order"; // a $ref',
        'to.have.jsonSchema({ $ref: name })',
        'ref: "Order"',
    ])('are not told by %s', (source) => {
        expect(scriptRefsIn(held(source), 'Order')).toEqual([]);
    });

    it('takes a name as it is written, not as a pattern', () => {
        expect(scriptRefsIn(held('{ $ref: "a.b" }'), 'a.b')).toHaveLength(1);
        expect(scriptRefsIn(held('{ $ref: "axb" }'), 'a.b')).toEqual([]);
    });

    it('gives each event its place, and nothing for what holds no script', () => {
        const source = '{ $ref: "Order" }';
        const file = { scripts: { onConnect: { source }, onMessage: { source }, odd: 3 } };

        expect(scriptRefsIn(file, 'Order')).toEqual([
            '/scripts/onConnect/source',
            '/scripts/onMessage/source',
        ]);
        expect(
            [null, 'text', {}, { scripts: null }].flatMap((value) => scriptRefsIn(value, 'Order')),
        ).toEqual([]);
    });
});
