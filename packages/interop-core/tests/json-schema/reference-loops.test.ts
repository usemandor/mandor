import { describe, expect, it } from 'vitest';

import { referenceLoops, targetOf } from '../../src/json-schema/reference-loops.js';

function at(name: string): { $ref: string } {
    return { $ref: `#/components/schemas/${name}` };
}

const ROOT = {
    components: {
        schemas: {
            Order: { properties: { customer: at('Customer'), line: at('Line') } },
            Customer: { properties: { orders: { type: 'array', items: at('Order') } } },
            Line: { type: 'object' },
        },
    },
};

describe('the models that cite one another', () => {
    const loops = referenceLoops(ROOT);

    it('are the ones that lead back to themselves', () => {
        expect(loops.recursive(at('Order').$ref)).toBe(true);
        expect(loops.recursive(at('Line').$ref)).toBe(false);
        expect(loops.together(at('Order').$ref, at('Customer').$ref)).toBe(true);
        expect(loops.together(at('Order').$ref, at('Line').$ref)).toBe(false);
    });

    it('are reached by a schema that leads to them however far', () => {
        expect(loops.reachedBy({ items: at('Customer') })).toBe(true);
        expect(loops.reachedBy({ items: at('Line') })).toBe(false);
    });

    it('reads a document once', () => {
        expect(referenceLoops(ROOT)).toBe(loops);
    });

    it('finds nothing where a reference leads nowhere', () => {
        expect(targetOf('https://example.com/a', ROOT)).toEqual({});
        expect(targetOf('#/components/schemas/Gone', ROOT)).toEqual({});
    });
});
