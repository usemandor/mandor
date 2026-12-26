import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import { underCollection } from '../resource/collection-resource.js';
import { pairedHomes } from './collection-homes.js';

/** The places that live under the collection route: the collection, its folders and its items. */
const UNDER_COLLECTION = new Set<ImportResource['place']>(['collection', 'folder', 'item']);

/** Where each collection of the import lands: its route in the workspace, by the one it arrives with. */
type Homes = ReadonlyMap<string, string>;

/**
 * Moves the whole import onto the routes its collections should take in this workspace. A
 * collection the same document wrote before keeps its own, as `pairedHomes` finds it; a
 * collection a person made is never touched: the import files its own under a new id, so nothing
 * the document carries lands inside a stranger's collection.
 */
export function placeCollection(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
    mint: () => string,
): readonly ImportResource[] {
    const collections = resources.filter((resource) => resource.place === 'collection');
    const homes = homesOf(collections, existing, mint);

    if (collections.every((collection) => homes.get(collection.route) === collection.route)) {
        return resources;
    }

    return resources.map((resource) => rerouted(resource, homes));
}

function homesOf(
    collections: readonly ImportResource[],
    existing: readonly ExistingResource[],
    mint: () => string,
): Homes {
    const paired = pairedHomes(
        collections,
        existing.filter((each) => each.place === 'collection'),
    );

    return new Map(collections.map((each) => [each.route, paired.get(each)?.route ?? mint()]));
}

/** The resource on the route of the collection it sits under, or as it came if it sits under none. */
function rerouted(resource: ImportResource, homes: Homes): ImportResource {
    if (!UNDER_COLLECTION.has(resource.place)) {
        return resource;
    }

    for (const [from, to] of homes) {
        const local = localRoute(resource.route, from);

        if (local !== undefined) {
            return { ...resource, route: underCollection(to, local) };
        }
    }

    return resource;
}

/** The route inside the collection, or nothing for a route that does not sit under it. */
function localRoute(route: string, collection: string): string | undefined {
    if (route === collection) {
        return '';
    }

    return route.startsWith(`${collection}/`) ? route.slice(collection.length + 1) : undefined;
}
