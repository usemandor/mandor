import { describe, expect, it } from 'vitest';

import { alignedByKey } from '../../src/plan/aligned-by-key.js';
import type { ExistingResource, ImportResource } from '../../src/index.js';

const source = { kind: 'postman', sourceId: 'shop' } as const;

function arriving(route: string, key: string): ImportResource {
    return {
        place: 'item',
        itemKind: 'http',
        route,
        name: route,
        fields: {},
        origin: { ...source, key },
        degradations: [],
    };
}

function standing(route: string, key: string): ExistingResource {
    return { place: 'item', route, name: route, origin: { ...source, key } };
}

describe('alignedByKey', () => {
    it('gives each of one name a different home, the one on its own route first', () => {
        const moved = alignedByKey(
            [arriving('api/new', 'k'), arriving('api/b', 'k'), arriving('api/other', 'k')],
            [standing('api/c', 'k'), standing('api/b', 'k')],
        );

        expect(moved.map((each) => each.route)).toEqual(['api/c', 'api/b', 'api/other']);
    });
});
