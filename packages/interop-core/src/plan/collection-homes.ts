import type { ItemOrigin } from '@mandor/schema';

import { sourceKey } from './source-key.js';

/** A collection a document brings, by the route it brings and the document it is in. */
export type ArrivingCollection = {
    document: string;
    route: string;
    name: string;
    origin: ItemOrigin;
};

/** A collection the workspace holds, with the import that wrote it when one did. */
export type StandingCollection = { route: string; name: string; origin?: ItemOrigin | undefined };

type Claiming = { name: string; origin: ItemOrigin };

type Owned = StandingCollection & { origin: ItemOrigin };

type Homes<Arriving> = Map<Arriving, StandingCollection>;

function isOwned(standing: StandingCollection): standing is Owned {
    return standing.origin !== undefined;
}

/** The one left on each side is the one the person renamed. */
function pairLast<Arriving>(
    left: readonly Arriving[],
    free: readonly StandingCollection[],
    homes: Homes<Arriving>,
): void {
    const [only] = left;
    const [home] = free;

    if (left.length === 1 && free.length === 1 && only !== undefined && home !== undefined) {
        homes.set(only, home);
    }
}

function pairSource<Arriving extends Claiming>(
    wanted: readonly Arriving[],
    owned: readonly Owned[],
    homes: Homes<Arriving>,
): void {
    const named = Map.groupBy(owned, (each) => each.name);
    const taken = new Set<StandingCollection>();

    for (const collection of wanted) {
        const home = named.get(collection.name)?.shift();

        if (home !== undefined) {
            homes.set(collection, home);
            taken.add(home);
        }
    }

    pairLast(
        wanted.filter((each) => !homes.has(each)),
        owned.filter((each) => !taken.has(each)),
        homes,
    );
}

/**
 * The standing collection of each one that arrives, never one for two. A source takes its own:
 * first the one of its name, and when one of them is left without a home and one standing without
 * an owner, those are the same, whatever the person renamed it to. One that is not in the answer
 * is new.
 */
export function pairedHomes<Arriving extends Claiming>(
    arriving: readonly Arriving[],
    standing: readonly StandingCollection[],
): ReadonlyMap<Arriving, StandingCollection> {
    const homes: Homes<Arriving> = new Map();
    const owned = Map.groupBy(standing.filter(isOwned), (each) => sourceKey(each.origin));
    const wanted = Map.groupBy(arriving, (each) => sourceKey(each.origin));

    for (const [source, collections] of wanted) {
        pairSource(collections, owned.get(source) ?? [], homes);
    }

    return homes;
}

/** By document, the collections of the workspace that are its own. One not named is new. */
export function collectionHomes(
    arriving: readonly ArrivingCollection[],
    standing: readonly StandingCollection[],
): ReadonlyMap<string, readonly string[]> {
    const homes = pairedHomes(arriving, standing);
    const found = new Map<string, string[]>();

    for (const collection of arriving) {
        const home = homes.get(collection);

        if (home !== undefined) {
            const own = found.get(collection.document) ?? [];

            own.push(home.route);
            found.set(collection.document, own);
        }
    }

    return found;
}
