import { describe, expect, it } from 'vitest';

import { RESOURCE_PLACES } from '../../src/resource/resource-place.js';
import { halfOf } from '../../src/scope/import-half.js';
import { INTEROP_SCOPES } from '../../src/scope/interop-scope.js';
import { placesInScope, resourcesInScope } from '../../src/scope/resources-in-scope.js';

const EVERY_PLACE = RESOURCE_PLACES.map((place) => ({ place }));

describe('the resources an import covers', () => {
    it('names the two scopes there are', () => {
        expect(INTEROP_SCOPES).toEqual(['collection', 'workspace']);
    });

    it('brings with a collection what it needs to be sent: its environments, connections and components', () => {
        expect([...placesInScope('collection')].sort()).toEqual([
            'collection',
            'connection',
            'environment',
            'folder',
            'globals',
            'item',
            'model',
            'response',
        ]);
    });

    it('keeps every place when the scope is the workspace', () => {
        expect(resourcesInScope(EVERY_PLACE, 'workspace')).toEqual(EVERY_PLACE);
    });

    it('gives one half: what hangs from a collection, or what goes beside it', () => {
        const beside = RESOURCE_PLACES.filter((place) => halfOf(place) === 'beside');

        expect([...placesInScope('collection', 'inside')].sort()).toEqual([
            'collection',
            'folder',
            'item',
        ]);
        expect([...placesInScope('collection', 'beside')].sort()).toEqual([
            'connection',
            'environment',
            'globals',
            'model',
            'response',
        ]);
        expect(resourcesInScope(EVERY_PLACE, 'workspace', 'beside')).toEqual(
            beside.map((place) => ({ place })),
        );
    });

    it('keeps what else a resource carries and the order it came in', () => {
        const resources = [
            { place: 'item', route: 'a/b' },
            { place: 'doc', route: 'guide.md' },
            { place: 'collection', route: 'a' },
        ] as const;

        expect(resourcesInScope(resources, 'collection')).toEqual([resources[0], resources[2]]);
    });
});
