import { childSpotsOf } from '../schema-strictness/schema-spots.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { valueAt } from './prune-cuts.js';
import { refersToItself, SHELVED } from './self-referring.js';

// The schema is anyone's: an imported document, or a text pasted beside the body. Its floors and
// repetitions are held to what an editor can show, so a sample never fills the memory of the
// process that draws it.

/** A floor, the ceiling beside it, and the most either asks of one list or one text. */
const CAPS = [
    ['minItems', 'maxItems', 64],
    ['minContains', 'maxContains', 64],
    ['minLength', 'maxLength', 1024],
] as const;

/** The most values the floors of a schema may force into one sample, one list inside another. */
const MOST_VALUES = 10_000;

/** The most characters the counted repetitions of one pattern may multiply to. */
const MOST_REPEATS = 100_000;

/** The items the engine gives a list that asks for no number of them. */
const DRAWN_ITEMS = 3;

/** How many levels a sample of a schema that ends goes down; the engine stops at five by itself. */
const DEEPEST = 16;

/** The keywords whose schema is drawn once for each item a floor asks for. */
const REPEATED: ReadonlySet<unknown> = new Set(['items', 'prefixItems', 'contains']);

/**
 * The caps written over the copy the generation reads: the verdict on the sample still reads the
 * schema as it was written. A pattern that repeats past the cap goes, and its type answers.
 */
export function capFloors(written: Record<string, unknown>): void {
    for (const [floor, ceiling, cap] of CAPS) {
        capped(written, floor, cap);
        capped(written, ceiling, cap);
    }

    const pattern = written['pattern'];

    if (typeof pattern === 'string' && repeatsOf(pattern) > MOST_REPEATS) {
        delete written['pattern'];
    }
}

function capped(written: Record<string, unknown>, key: string, cap: number): void {
    const stated = written[key];

    if (typeof stated === 'number') {
        written[key] = Math.min(stated, cap);
    }
}

function repeatsOf(pattern: string): number {
    return Array.from(pattern.matchAll(/\{(\d+)/g)).reduce(
        (product, [, count]) => product * Math.max(1, Number(count)),
        1,
    );
}

/** Whether the floors multiply past what a sample can hold, however little each asks alone. */
export function forcesTooMuch(schema: unknown): boolean {
    return weightOf(schema, { root: schema, weighed: new Map(), fewest: 1 }) > MOST_VALUES;
}

/**
 * The levels the engine may go down, where the sample can hold them: a schema that refers to
 * itself, or one whose lists would multiply past a sample, is cut where the engine cuts.
 */
export function deepestLevel(schema: unknown): number | undefined {
    const reading = { root: schema, weighed: new Map(), fewest: DRAWN_ITEMS };

    return refersToItself(schema) || weightOf(schema, reading) > MOST_VALUES ? undefined : DEEPEST;
}

/** One weighing: the document, its references already weighed, and the items a list holds at least. */
type Weighing = { root: unknown; weighed: Map<string, number>; fewest: number };

/**
 * How many values the floors make of one schema, about. A reference is weighed once, and one that
 * comes back to itself weighs one: the generator cuts a recursion on its own.
 */
function weightOf(node: unknown, reading: Weighing): number {
    if (!isRecord(node)) {
        return 1;
    }

    const least = node['minItems'];
    const asked = typeof least === 'number' ? Math.min(least, CAPS[0][2]) : 0;
    const times = Math.max(reading.fewest, asked);
    const held = childSpotsOf({ path: [], schema: node, inPlace: false })
        .filter(({ path }) => !SHELVED.has(path[0]))
        .reduce(
            (sum, { path, schema }) =>
                sum + weightOf(schema, reading) * (REPEATED.has(path[0]) ? times : 1),
            0,
        );

    return 1 + held + referredWeight(node['$ref'], reading);
}

function referredWeight(ref: unknown, reading: Weighing): number {
    if (typeof ref !== 'string' || !ref.startsWith('#')) {
        return 0;
    }

    const { root, weighed } = reading;
    const known = weighed.get(ref);

    if (known !== undefined) {
        return known;
    }

    weighed.set(ref, 1);

    const weight = weightOf(valueAt(root, ref.slice(1)), reading);

    weighed.set(ref, weight);

    return weight;
}
