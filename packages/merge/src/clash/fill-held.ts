import type { MergeConflict } from '../value/merge-conflict.js';
import { keptRows } from '../value/kept-rows.js';
import { isObject } from '../value/plain-object.js';
import { Unanswered } from './held-values.js';
import type { Picks } from './text-with.js';

/** Values ready to be filled: the units they depend on and what a choice of sides makes. */
export type Fillable = {
    ids: readonly string[];
    fill: (picks: Picks) => unknown;
    /** Of a list: what each of its places holds. */
    rows?: readonly Fillable[];
    /** Of a map: what each of its keys holds. */
    keys?: readonly (readonly [string, Fillable])[];
};

/** What fills the gap of one question. */
export type Gap = (conflict: MergeConflict) => Fillable;

/** Fillable again only when one of its units was picked; else it is the very same value. */
export function filled(ids: readonly string[], fill: (picks: Picks) => unknown): Fillable {
    const mine = fill({});

    return {
        ids,
        fill: (picks) => (ids.some((id) => Object.hasOwn(picks, id)) ? fill(picks) : mine),
    };
}

/** A list or a map over what it holds: the value as it is when nothing in it is asked. */
function holding(node: unknown, items: Fillable[], fill: (picks: Picks) => unknown): Fillable {
    const ids = items.flatMap((item) => item.ids);

    return ids.length === 0 ? { ids, fill: () => node } : filled(ids, fill);
}

/** A side that does not have the thing leaves it out of the list or the map it sits in. */
export function fillHeld(node: unknown, gap: Gap): Fillable {
    if (node instanceof Unanswered) {
        return gap(node.conflict);
    }

    if (Array.isArray(node)) {
        const items = node.map((each) => fillHeld(each, gap));

        return {
            ...holding(node, items, (picks) => items.flatMap((item) => keptRows(item.fill(picks)))),
            rows: items,
        };
    }

    if (isObject(node)) {
        const entries = Object.entries(node).map(
            ([key, value]) => [key, fillHeld(value, gap)] as const,
        );
        const items = entries.map(([, item]) => item);

        const filledEntries = (picks: Picks): unknown =>
            Object.fromEntries(
                entries
                    .map(([key, item]) => [key, item.fill(picks)] as const)
                    .filter(([, value]) => value !== undefined),
            );

        return { ...holding(node, items, filledEntries), keys: entries };
    }

    return { ids: [], fill: () => node };
}
