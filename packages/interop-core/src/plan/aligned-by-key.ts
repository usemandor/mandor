import type { ItemOrigin } from '@mandor/schema';

import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import type { ResourcePlace } from '../resource/resource-place.js';
import { keepRoutesApart } from './keep-routes-apart.js';
import { sourceKey } from './source-key.js';

/** The items of one source under one name: by route, and in order with how many are passed. */
type Named = { byRoute: Map<string, ExistingResource>; sorted: ExistingResource[]; next: number };

type Claims = {
    homes: Map<ImportResource, ExistingResource>;
    claimed: Set<ExistingResource>;
};

/** One thing, one source, one key; a resource that names nothing has none. */
function nameOf(place: ResourcePlace, origin: ItemOrigin): string | undefined {
    const { key } = origin;

    return key === undefined || key.trim() === ''
        ? undefined
        : JSON.stringify([place, sourceKey(origin), key]);
}

function indexOf(existing: readonly ExistingResource[]): ReadonlyMap<string, Named> {
    const index = new Map<string, Named>();
    const sorted = existing.toSorted((a, b) => a.route.localeCompare(b.route, 'en'));

    for (const each of sorted) {
        const name = each.origin === undefined ? undefined : nameOf(each.place, each.origin);

        if (name !== undefined) {
            const named: Named = index.get(name) ?? { byRoute: new Map(), sorted: [], next: 0 };

            named.byRoute.set(each.route, each);
            named.sorted.push(each);
            index.set(name, named);
        }
    }

    return index;
}

function claim(claims: Claims, resource: ImportResource, home: ExistingResource | undefined): void {
    if (home !== undefined && !claims.claimed.has(home)) {
        claims.homes.set(resource, home);
        claims.claimed.add(home);
    }
}

/** The first of those of that name that nobody has taken. */
function firstFree(named: Named, claimed: ReadonlySet<ExistingResource>) {
    let found = named.sorted[named.next];

    while (found !== undefined && claimed.has(found)) {
        named.next += 1;
        found = named.sorted[named.next];
    }

    return found;
}

/**
 * The one each resource that names itself takes of those its own source wrote under that name.
 * Two of one source under one name (a copy made in the app): the one on the route the resource
 * brought wins, else the first by route. Each one answers one resource.
 */
export function homesByKey(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
): ReadonlyMap<ImportResource, ExistingResource> {
    const index = indexOf(existing);
    const claims: Claims = { homes: new Map(), claimed: new Set() };
    const namedFor = (resource: ImportResource): Named | undefined => {
        const name = nameOf(resource.place, resource.origin);

        return name === undefined ? undefined : index.get(name);
    };

    for (const resource of resources) {
        claim(claims, resource, namedFor(resource)?.byRoute.get(resource.route));
    }

    for (const resource of resources.filter((each) => !claims.homes.has(each))) {
        const named = namedFor(resource);

        claim(claims, resource, named && firstFree(named, claims.claimed));
    }

    return claims.homes;
}

/**
 * Each resource that names itself, and finds an item its own source wrote under that name, takes
 * that item's route: what the person renamed or moved stays one item, and a summary that changed
 * does not make a second one. A resource that names nothing, or whose name finds nothing, keeps
 * the route it brought, and an item with no key is found by its route as it always was.
 */
export function alignedByKey(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
): readonly ImportResource[] {
    const homes = homesByKey(resources, existing);

    return keepRoutesApart(
        resources,
        resources.map((resource) => {
            const home = homes.get(resource);

            return home === undefined ? resource : { ...resource, route: home.route };
        }),
    );
}
