import type { RequestLine } from './request-line.js';

/** A pair as somebody wrote it, in a url or in a text: what it says, and nothing the row carries. */
type SpelledLine = {
    /** Absent leaves the description of the row as it was; empty takes it away. */
    description?: string | undefined;
    /** Absent leaves the switch of the row as it was. */
    enabled?: boolean | undefined;
    key: string;
    value: string;
};

/** The place of a row in the list the search walks, or nothing when no row answers. */
type Found = number | undefined;

type Side = 'standing' | 'went';

type Pass = {
    fits: (spelled: SpelledLine, row: RequestLine) => boolean;
    side: Side;
};

function sameBoth(spelled: SpelledLine, row: RequestLine): boolean {
    return spelled.key === row.key && spelled.value === row.value;
}

function sameKey(spelled: SpelledLine, row: RequestLine): boolean {
    return spelled.key === row.key;
}

/** The order rows are looked for in: the ones standing before the ones that went, the whole pair before its key. */
const PASSES: readonly Pass[] = [
    { fits: sameBoth, side: 'standing' },
    { fits: sameKey, side: 'standing' },
    { fits: sameBoth, side: 'went' },
    { fits: sameKey, side: 'went' },
];

/** Whether the row at a place is on a side, when the rows that went come after the `split` first ones. */
const ON_SIDE: Readonly<Record<Side, (at: number, split: number) => boolean>> = {
    standing: (at, split) => at < split,
    went: (at, split) => at >= split,
};

function standsFor(spelled: SpelledLine, row: RequestLine | undefined): boolean {
    return row !== undefined && sameBoth(spelled, row);
}

/** How many pairs, from the start, say the same as the row in their place. */
function unchangedFromStart(spelled: readonly SpelledLine[], rows: readonly RequestLine[]): number {
    const stop = spelled.findIndex((line, at) => !standsFor(line, rows[at]));

    return stop === -1 ? spelled.length : stop;
}

/** The rows the start and the end of the text say were not touched: what is edited is what lies between. */
function edgeOwners(spelled: readonly SpelledLine[], standing: readonly RequestLine[]): Found[] {
    const head = unchangedFromStart(spelled, standing);
    const tail = unchangedFromStart(spelled.slice(head).reverse(), standing.slice(head).reverse());
    const behind = spelled.length - tail;

    return spelled.map((_, at) => {
        if (at < head) {
            return at;
        }

        return at >= behind ? standing.length - spelled.length + at : undefined;
    });
}

function firstFree(
    rows: readonly RequestLine[],
    taken: ReadonlySet<Found>,
    within: (at: number) => boolean,
    fits: (row: RequestLine) => boolean,
): Found {
    const at = rows.findIndex((row, place) => within(place) && !taken.has(place) && fits(row));

    return at === -1 ? undefined : at;
}

/** A row that stood and nobody took, for each pair left without one, when there are just as many. */
function renamed(owner: Found[], taken: ReadonlySet<Found>, split: number): void {
    const open = owner.flatMap((found, at) => (found === undefined ? [at] : []));
    const idle = Array.from({ length: split }, (_, at) => at).filter((at) => !taken.has(at));

    if (open.length === idle.length) {
        open.forEach((at, n) => {
            owner[at] = idle[n];
        });
    }
}

/** Which row, by its place in `rows`, each pair is. The first `split` rows stand; the rest went. */
function ownersOf(
    spelled: readonly SpelledLine[],
    rows: readonly RequestLine[],
    split: number,
): Found[] {
    const owner = edgeOwners(spelled, rows.slice(0, split));
    const taken = new Set(owner);

    for (const pass of PASSES) {
        const within = (at: number): boolean => ON_SIDE[pass.side](at, split);

        spelled.forEach((line, at) => {
            if (owner[at] === undefined) {
                owner[at] = firstFree(rows, taken, within, (row) => pass.fits(line, row));
                taken.add(owner[at]);
            }
        });
    }

    renamed(owner, taken, split);

    return owner;
}

function descriptionOf(written: string | undefined, kept: string | undefined): string | undefined {
    if (written === undefined) {
        return kept;
    }

    return written === '' ? undefined : written;
}

function freshLine(spelled: SpelledLine): RequestLine {
    const description = descriptionOf(spelled.description, undefined);

    return {
        enabled: spelled.enabled ?? true,
        key: spelled.key,
        value: spelled.value,
        ...(description === undefined ? {} : { description }),
    };
}

/** Whether a document gave the row more than its pair: the shape of its value, or that it is asked for. */
function hasContract(row: RequestLine): boolean {
    return row.schema !== undefined || row.required !== undefined;
}

/**
 * Whether the row leaves its contract behind by taking another key: the document gave it to the
 * old name and no table shows it, so under the new one it would say what nobody wrote.
 */
function leavesContract(spelled: SpelledLine, row: RequestLine): boolean {
    return spelled.key !== row.key && hasContract(row);
}

/** The row with what was written on it, or the row itself when the writing changes nothing. */
function writtenLine<T extends RequestLine>(spelled: SpelledLine, row: T): T {
    const enabled = spelled.enabled ?? row.enabled;
    const description = descriptionOf(spelled.description, row.description);

    if (
        spelled.key === row.key &&
        spelled.value === row.value &&
        enabled === row.enabled &&
        description === row.description
    ) {
        return row;
    }

    return {
        ...row,
        enabled,
        key: spelled.key,
        value: spelled.value,
        ...(description === row.description ? {} : { description }),
        ...(leavesContract(spelled, row) ? { required: undefined, schema: undefined } : {}),
    };
}

/**
 * The rows a list of written pairs is, given the rows there were: each pair takes the row it
 * was — the same one when it says the same, the one with its key when it says another value,
 * one that went when it brings its key back — and keeps everything that row carried, so what
 * somebody writes in a url or in a text does not erase what neither shows. `gone` holds the
 * rows to offer again to the next call: the ones left over, and the ones whose new key left a
 * contract behind, so writing the old name back finds it.
 */
export function matchedRequestLines<T extends RequestLine>(
    spelled: readonly SpelledLine[],
    known: readonly T[],
    gone: readonly T[] = [],
): { gone: T[]; lines: (RequestLine | T)[] } {
    const rows = [...known, ...gone];
    const owner = ownersOf(spelled, rows, known.length);
    const taken = spelled.map((line, at) => {
        const place = owner[at];

        return { line, place, row: place === undefined ? undefined : rows[place] };
    });
    const whole = new Set(
        taken
            .filter(({ line, row }) => row !== undefined && !leavesContract(line, row))
            .map(({ place }) => place),
    );

    return {
        gone: rows.filter((_, at) => !whole.has(at)),
        lines: taken.map(({ line, row }) =>
            row === undefined ? freshLine(line) : writtenLine(line, row),
        ),
    };
}
