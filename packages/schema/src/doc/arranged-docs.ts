import { byDocTitle } from './doc-title.js';

/** One thing of a level, as the order tells it apart and as it is sorted without one. */
export type ArrangedEntry = { key: string; title: string };

/** Where the saved order first names each key. */
function placesOf(order: readonly string[]): ReadonlyMap<string, number> {
    // Read from the end: of a key named twice, the first place is the one that stays.
    return new Map(order.map((key, at) => [key, at] as const).toReversed());
}

/**
 * The order a level of the docs reads in: what the saved order names keeps its place, and the
 * rest follows by title. A level nobody ordered is therefore by title.
 */
export function arrangedDocs<Entry extends ArrangedEntry>(
    order: readonly string[],
    entries: readonly Entry[],
): Entry[] {
    const places = placesOf(order);
    // What the order does not name goes after all it does.
    const placeIn = (key: string): number => places.get(key) ?? order.length;

    return entries.toSorted(
        (one, other) =>
            placeIn(one.key) - placeIn(other.key) ||
            byDocTitle(
                { name: one.key, title: one.title },
                { name: other.key, title: other.title },
            ),
    );
}
