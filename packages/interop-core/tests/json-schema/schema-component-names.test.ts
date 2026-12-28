// `schema-components.ts`: the name each definition takes is told by what it says with all it
// reaches, and each one is read once however many reach it.
import { describe, expect, it } from 'vitest';

import { schemaComponents } from '../../src/json-schema/schema-components.js';

/** Models that cite each other in one ring, so that each one reaches them all. */
function ring(count: number, last: unknown = { type: 'string' }): Record<string, unknown> {
    const models = Array.from({ length: count }, (_, at): [string, unknown] => [
        `M${String(at)}`,
        { properties: { next: { $ref: `#/$defs/M${String((at + 1) % count)}` } } },
    ]);
    const end = { properties: { next: { $ref: '#/$defs/M0' }, end: last } };

    return Object.fromEntries([...models.slice(0, -1), [`M${String(count - 1)}`, end]]);
}

describe('the names of models that reach each other', () => {
    it('are one component for rings that say the same, and new ones when one says else', () => {
        const hoist = schemaComponents();

        hoist.hoisted({ $ref: '#/$defs/M0', $defs: ring(3) });
        hoist.hoisted({ $ref: '#/$defs/M0', $defs: ring(3) });
        hoist.hoisted({ $ref: '#/$defs/M0', $defs: ring(3, { type: 'integer' }) });

        expect(Object.keys(hoist.components())).toEqual(['M0', 'M1', 'M2', 'M02', 'M12', 'M22']);
    });

    it('read each model a few times, however many others reach it', () => {
        let reads = 0;
        const models = ring(30);
        const counted = new Proxy(Object.assign({}, models['M7']), {
            ownKeys: (target) => {
                reads += 1;

                return Object.keys(target);
            },
        });

        schemaComponents().hoisted({ $ref: '#/$defs/M0', $defs: { ...models, M7: counted } });

        expect(reads).toBeLessThan(10);
    });

    it('names a model that only says yes or no', () => {
        const hoist = schemaComponents();

        hoist.hoisted({ items: { $ref: '#/$defs/Any' }, $defs: { Any: true } });

        expect(hoist.components()).toEqual({ Any: true });
    });

    it('keeps the letters of a name with accents, and its references with it', () => {
        const hoist = schemaComponents();

        const written = hoist.hoisted({
            properties: { a: { $ref: '#/$defs/Año' }, b: { $ref: '#/$defs/Ano' } },
            $defs: { Año: { type: 'integer' }, Ano: { type: 'string' } },
        });

        expect(Object.keys(hoist.components())).toEqual(['Ano', 'Ano2']);
        expect(written).toMatchObject({
            properties: {
                a: { $ref: '#/components/schemas/Ano' },
                b: { $ref: '#/components/schemas/Ano2' },
            },
        });
    });
});
