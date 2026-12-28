import type { PartLine } from '../parts/file-part.js';
import { readsAsItsValue } from '../parts/read-parts.js';
import { renderValue } from '../parts/render-value.js';
import { keptRows } from '../value/kept-rows.js';
import type { Fillable } from './fill-held.js';
import type { Picks } from './text-with.js';

/** The rows of one list around the one a unit sits in, with ours and with theirs kept in it. */
type Stretch = {
    name: string;
    /** The line of the part where the stretch starts. */
    at: number;
    /** Whether the list goes on past its last row. */
    more: boolean;
    ours: PartLine[];
    theirs: PartLine[];
};

/** `reach` is how many rows are read on each side. Nothing for a unit that sits in no row. */
export type Near = (id: string, reach: number) => Stretch | undefined;

/** Where the row of a unit is: its list, its place in it and the line of the part it starts at. */
type Place = { name: string; items: readonly Fillable[]; index: number; at: number };

function linesOf(items: readonly Fillable[], name: string, picks: Picks): PartLine[] {
    return renderValue(
        items.flatMap((item) => keptRows(item.fill(picks))),
        name,
    );
}

function placeRows(places: Map<string, Place>, name: string, items: readonly Fillable[]): void {
    let at = 0;

    for (const [index, item] of items.entries()) {
        for (const id of item.ids) {
            places.set(id, { name, items, index, at });
        }

        at += linesOf([item], name, {}).length;
    }
}

/**
 * The lists of a file that read row after row, so a unit can be read beside its neighbours and not
 * with the whole file: a list of thousands would be written again once for each of them.
 */
export function nearRows(values: Fillable): Near {
    const places = new Map<string, Place>();

    // A file asked as a whole map has no keys to walk.
    for (const [name, { ids, rows = [] }] of values.keys ?? []) {
        if (ids.length > 0 && readsAsItsValue(name)) {
            placeRows(places, name, rows);
        }
    }

    return (id, reach) => {
        const place = places.get(id);

        if (place === undefined) {
            return undefined;
        }

        const { name, items, index } = place;
        const from = Math.max(0, index - reach);
        const rows = items.slice(from, index + reach + 1);
        const before = linesOf(items.slice(from, index), name, {}).length;

        return {
            name,
            at: place.at - before,
            more: index + reach + 1 < items.length,
            ours: linesOf(rows, name, {}),
            theirs: linesOf(rows, name, { [id]: 'theirs' }),
        };
    };
}
