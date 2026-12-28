import { describe, expect, it } from 'vitest';

import { mulberry32 } from '../../src/schema-to-value/random.js';
import { schemaToValue } from '../../src/schema-to-value/schema-to-value.js';

describe('mulberry32', () => {
    it('draws the same sequence twice from the same seed', () => {
        const one = mulberry32(42);
        const other = mulberry32(42);

        expect([one(), one(), one()]).toEqual([other(), other(), other()]);
    });

    it('draws another sequence from another seed', () => {
        const one = mulberry32(1);
        const other = mulberry32(2);

        expect(one()).not.toBe(other());
    });

    it('draws fractions between 0 and 1', () => {
        const draw = mulberry32(7);

        for (let step = 0; step < 100; step += 1) {
            const value = draw();

            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThan(1);
        }
    });
});

describe('a seeded sample', () => {
    it('is the same body each time it is asked for', () => {
        const schema = JSON.stringify({
            type: 'object',
            properties: {
                at: { type: 'string', format: 'date-time' },
                price: { type: 'number', minimum: 0, multipleOf: 0.01 },
                code: { type: 'string', pattern: '^\\p{L}{4}$' },
                of: { oneOf: [{ type: 'string' }, { type: 'integer' }] },
                tags: { type: 'array', uniqueItems: true, minItems: 3, items: { type: 'string' } },
            },
        });

        expect(schemaToValue(schema, { seed: 9 })).toBe(schemaToValue(schema, { seed: 9 }));
    });
});
