import { describe, expect, it } from 'vitest';

import { importPlan, type ExistingResource, type ImportResource } from '../../src/index.js';

const origin = { kind: 'postman', sourceId: 'shop' } as const;

function arriving(at: number): ImportResource {
    return {
        place: 'item',
        itemKind: 'http',
        route: `shop/i${String(at)}`,
        name: `item ${String(at)}`,
        fields: {},
        origin: { ...origin, key: `k${String(at)}` },
        degradations: [],
    };
}

/** Ten thousand items the source wrote, each moved by the person to another folder. */
function moved(at: number): ExistingResource {
    return {
        place: 'item',
        route: `shop/kept/i${String(at)}`,
        name: `item ${String(at)}`,
        origin: { ...origin, key: `k${String(at)}` },
    };
}

describe('the plan of ten thousand items against ten thousand', () => {
    const places = Array.from({ length: 10_000 }, (_, at) => at);

    it('finds every one by its key, in the order it arrived', () => {
        const plan = importPlan(places.map(arriving), places.map(moved), () => 'minted');

        expect(plan.entries).toHaveLength(10_000);
        expect(plan.entries[9999]).toMatchObject({ class: 'update', route: 'shop/kept/i9999' });
    });

    it('tells every one that is gone', () => {
        const plan = importPlan([arriving(0)], places.map(moved), () => 'minted');

        expect(plan.entries.filter((entry) => entry.class === 'removal')).toHaveLength(9999);
    });

    it('takes one key shared by all of them', () => {
        const shared = (resource: ImportResource): ImportResource => ({
            ...resource,
            origin: { ...origin, key: 'same' },
        });
        const plan = importPlan(
            places.map((at) => shared(arriving(at))),
            places.map((at) => ({ ...moved(at), origin: { ...origin, key: 'same' } })),
            () => 'minted',
        );

        expect(plan.entries).toHaveLength(10_000);
        expect(plan.entries.every((entry) => entry.class === 'update')).toBe(true);
    });
});
