import { describe, expect, it } from 'vitest';

import { refCallIn, refSpanIn } from '../../src/named-schemas/ref-span.js';

function spanned(text: string, name: string, after?: string): string | undefined {
    const span = refSpanIn(text, name, after);

    return span === undefined ? undefined : `${text.slice(0, span.from)}|${name}`;
}

describe('finding where a text calls a model', () => {
    it('lands on the name inside the first $ref, not on the word elsewhere', () => {
        const text = '{ "title": "Order", "items": { "$ref": "Order" } }';

        expect(spanned(text, 'Order')).toBe('{ "title": "Order", "items": { "$ref": "|Order');
    });

    it('selects the name and nothing around it', () => {
        const text = '{ "$ref": "Order" }';
        const span = refSpanIn(text, 'Order');

        expect(text.slice(span?.from, span?.to)).toBe('Order');
    });

    it('reads the call of a script, whatever its quotes', () => {
        expect(spanned("check({ $ref: 'Order' });", 'Order')).toBe("check({ $ref: '|Order");
        expect(spanned('s["$ref"] = `Order`', 'Order')).toBe('s["$ref"] = `|Order');
        expect(spanned('parse("{\\"$ref\\":\\"Order\\"}")', 'Order')).toBeDefined();
    });

    it('takes a name with pattern characters as written', () => {
        expect(refSpanIn('{ "$ref": "axb" }', 'a.b')).toBeUndefined();
        expect(refSpanIn('{ "$ref": "a.b" }', 'a.b')).toBeDefined();
    });

    it('starts at the field asked for, whose ref is not the first one', () => {
        const text = '{ "seller": { "$ref": "User" }, "buyer": { "$ref": "User" } }';

        expect(spanned(text, 'User', 'buyer')).toBe(
            '{ "seller": { "$ref": "User" }, "buyer": { "$ref": "|User',
        );
        expect(spanned(text, 'User', 'gone')).toBe('{ "seller": { "$ref": "|User');
    });

    it('lands on the name a discriminator maps to when no $ref writes it', () => {
        const text = '{ "discriminator": { "mapping": { "card": "Card" } } }';

        expect(spanned(text, 'Card')).toBe('{ "discriminator": { "mapping": { "card": "|Card');
    });

    it('finds nothing once the reference is gone, and no $ref in a mapping', () => {
        expect(refSpanIn('{ "type": "string" }', 'Order')).toBeUndefined();
        expect(refCallIn('{ "mapping": { "a": "Order" } }', 'Order')).toBeUndefined();
    });
});
