import { describe, expect, it } from 'vitest';

import { demandedShape, sampledShape } from '../../src/json-schema/sampled-schema.js';
import { unrolledSizes } from '../../src/json-schema/unrolled.js';

function at(name: string): { $ref: string } {
    return { $ref: `#/components/schemas/${name}` };
}

function layers(count: number): Record<string, unknown> {
    const schemas = Array.from({ length: count }, (_, layer): [string, unknown] => {
        const under = at(`L${String(layer + 1)}`);
        const last = layer === count - 1;

        return [
            `L${String(layer)}`,
            { type: 'object', properties: last ? {} : { a: under, b: under } },
        ];
    });

    return { components: { schemas: Object.fromEntries(schemas) } };
}

describe('how large a schema comes to with its references written out', () => {
    it('counts every way down to a model without walking them', () => {
        expect(unrolledSizes(layers(3), sampledShape)(at('L0'))).toBe(7);
        expect(unrolledSizes(layers(60), sampledShape)(at('L0'))).toBe(2 ** 60 - 1);
    });

    it('counts for the least value only what cannot be left out', () => {
        expect(unrolledSizes(layers(60), demandedShape)(at('L0'))).toBe(1);
    });

    it('adds nothing on the way back of a loop', () => {
        const root = { components: { schemas: { Node: { items: at('Node') } } } };

        expect(unrolledSizes(root, sampledShape)(at('Node'))).toBe(1);
    });

    it('sizes a chain of any length', () => {
        const chain = Array.from({ length: 50_000 }, (_, index): [string, unknown] => [
            `C${String(index)}`,
            index === 49_999 ? {} : { items: at(`C${String(index + 1)}`) },
        ]);
        const root = { components: { schemas: Object.fromEntries(chain) } };

        expect(unrolledSizes(root, sampledShape)(at('C0'))).toBe(50_000);
    });
});
