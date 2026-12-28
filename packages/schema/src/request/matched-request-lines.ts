import type { RequestLine } from './request-line.js';

/** A pair as somebody wrote it, in a url or in a text: what it says, and nothing the row carries. */
export type SpelledLine = {
    /** Whether the pair was written with no `=`. Absent leaves the row as it was. */
    bare?: boolean | undefined;
    /** Absent leaves the description of the row as it was; empty takes it away. */
    description?: string | undefined;
    /** Absent leaves the switch of the row as it was. */
    enabled?: boolean | undefined;
    key: string;
    value: string;
};

type Pair = Pick<SpelledLine, 'key' | 'value'>;

/** The place of a row in the list the search walks, or nothing when no row answers. */
type Found = number | undefined;

/** A row and its place in that list: the rows that stand, and the ones that went behind them. */
type Placed = { at: number; row: RequestLine };

type Side = 'standing' | 'went';

type Pass = {
    /** What a pair and a row have to say alike for the row to be the one the pair was. */
    nameOf: (line: Pair) => string;
    side: Side;
};

/** How many of the rows that had already gone are still offered after a change, the newest first. */
const MOST_GONE = 5_000;

function wholePairOf({ key, value }: Pair): string {
    return JSON.stringify([key, value]);
}

function keyOf({ key }: Pair): string {
    return key;
}

/** The order rows are looked for in: the ones standing before the ones that went, the whole pair before its key. */
const PASSES: readonly Pass[] = [
    { nameOf: wholePairOf, side: 'standing' },
    { nameOf: keyOf, side: 'standing' },
    { nameOf: wholePairOf, side: 'went' },
    { nameOf: keyOf, side: 'went' },
];

function standsFor(spelled: SpelledLine, row: RequestLine | undefined): boolean {
    return spelled.key === row?.key && spelled.value === row.value;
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

/** The rows nobody took yet by what a pass looks for, the first one of each name last, to be popped. */
function freeRowsOf(
    rows: readonly Placed[],
    taken: ReadonlySet<Found>,
    nameOf: Pass['nameOf'],
): Map<string, Placed[]> {
    const free = rows.filter(({ at }) => !taken.has(at)).reverse();

    return Map.groupBy(free, ({ row }) => nameOf(row));
}

/** Gives the rows that stand and nobody took to the pairs left without one, when there are just as many. */
function assignIdle(owner: Found[], taken: ReadonlySet<Found>, standing: number): void {
    const open = owner.flatMap((found, at) => (found === undefined ? [at] : []));
    const idle = Array.from({ length: standing }, (_, at) => at).filter((at) => !taken.has(at));

    if (open.length === idle.length) {
        open.forEach((at, n) => {
            owner[at] = idle[n];
        });
    }
}

/** Which row each pair is, by its place in the list of the rows that stand and the ones that went. */
function ownersOf(
    spelled: readonly SpelledLine[],
    standing: readonly RequestLine[],
    went: readonly RequestLine[],
): Found[] {
    const owner = edgeOwners(spelled, standing);
    const taken = new Set(owner);
    const rows: Readonly<Record<Side, readonly Placed[]>> = {
        standing: standing.map((row, at) => ({ at, row })),
        went: went.map((row, at) => ({ at: standing.length + at, row })),
    };

    for (const { nameOf, side } of PASSES) {
        const free = freeRowsOf(rows[side], taken, nameOf);

        spelled.forEach((line, at) => {
            if (owner[at] === undefined) {
                owner[at] = free.get(nameOf(line))?.pop()?.at;
                taken.add(owner[at]);
            }
        });
    }

    assignIdle(owner, taken, standing.length);

    return owner;
}

function descriptionOf(written: string | undefined, kept: string | undefined): string | undefined {
    if (written === undefined) {
        return kept;
    }

    return written === '' ? undefined : written;
}

/** Whether the pair has no `=`: only with no value, as the text says or as the row had it. */
function bareOf(spelled: SpelledLine, row?: RequestLine): boolean {
    return spelled.value === '' && (spelled.bare ?? row?.bare === true);
}

function freshLine(spelled: SpelledLine): RequestLine {
    const description = descriptionOf(spelled.description, undefined);

    return {
        enabled: spelled.enabled ?? true,
        key: spelled.key,
        value: spelled.value,
        ...(bareOf(spelled) ? { bare: true } : {}),
        ...(description === undefined ? {} : { description }),
    };
}

/** Whether a document gave the row more than its pair: the shape of its value, or that it is asked for. */
function hasContract(row: RequestLine): boolean {
    return row.schema !== undefined || row.required !== undefined;
}

type Written = Pick<RequestLine, 'description' | 'enabled' | 'key' | 'value'> & { bare: boolean };

function saysTheSame(written: Written, row: RequestLine): boolean {
    return (
        written.key === row.key &&
        written.value === row.value &&
        written.enabled === row.enabled &&
        written.description === row.description &&
        written.bare === (row.bare === true)
    );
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
    const written = {
        bare: bareOf(spelled, row),
        description: descriptionOf(spelled.description, row.description),
        enabled: spelled.enabled ?? row.enabled,
        key: spelled.key,
        value: spelled.value,
    };

    if (saysTheSame(written, row)) {
        return row;
    }

    return {
        ...row,
        enabled: written.enabled,
        key: written.key,
        value: written.value,
        ...(written.bare === (row.bare === true) ? {} : { bare: written.bare || undefined }),
        ...(written.description === row.description ? {} : { description: written.description }),
        ...(leavesContract(spelled, row) ? { required: undefined, schema: undefined } : {}),
    };
}

/**
 * The rows a list of written pairs is, given the rows there were: each pair takes the row it
 * was — the same one when it says the same, the one with its key when it says another value,
 * one that went when it brings its key back — and keeps everything that row carried, so what
 * somebody writes in a url or in a text does not erase what neither shows. `gone` holds the
 * rows to offer again to the next call: the ones left over, and the ones whose new key left a
 * contract behind, so writing the old name back finds it. `places` says where each line stood,
 * and nothing for one brought back, or new.
 */
export function matchedRequestLines<T extends RequestLine>(
    spelled: readonly SpelledLine[],
    known: readonly T[],
    gone: readonly T[] = [],
): { gone: T[]; lines: (RequestLine | T)[]; places: (number | undefined)[] } {
    const rows = [...known, ...gone];
    const owner = ownersOf(spelled, known, gone);
    const pairs = spelled.map((line, at) => {
        const place = owner[at];

        return { line, place, row: place === undefined ? undefined : rows[place] };
    });
    const whole = new Set(
        pairs
            .filter(({ line, row }) => row !== undefined && !leavesContract(line, row))
            .map(({ place }) => place),
    );

    return {
        gone: rows.filter((_, at) => at < known.length + MOST_GONE && !whole.has(at)),
        lines: pairs.map(({ line, row }) =>
            row === undefined ? freshLine(line) : writtenLine(line, row),
        ),
        places: owner.map((place) =>
            place === undefined || place >= known.length ? undefined : place,
        ),
    };
}
