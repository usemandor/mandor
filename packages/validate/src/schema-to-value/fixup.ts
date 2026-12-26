import RandExp from 'randexp';

import { schemaEntriesOf } from '../schema-strictness/schema-spots.js';
import { isRecord } from '../validate-value/schema-issue.js';

/** A regex that draws nothing: it looks ahead or behind, and no inversion of it is attempted. */
const LOOKAROUND = /\(\?[<!=]/;

/** `\p{…}` and `\P{…}`: `randexp` does not know them, and would write them as the letters they are. */
const UNICODE_CLASS = /(?<!\\)(?:\\\\)*\\[pP]\{/;

/** How many values are drawn of a pattern before settling for one of another length. */
const DRAWS = 50;

/** How far an open repetition goes when the schema bounds the length, as `randexp` goes by itself. */
const REPEATS = 100;

/** The length `minLength` and `maxLength` ask of a string. */
type Bounds = { min: number; max: number };

/**
 * What the standard allows and the engine mangles, said before generating. Two fixes, both the
 * standard's own words: a `pattern` the engine would answer with letters where digits go is
 * answered here — a value that meets it, drawn by `randexp` with the same seed the generation
 * carries — and the tuple form of `items` (draft-07) is written the way the engine reads it
 * (`prefixItems`, 2020-12), generating nothing past what the tuple names.
 *
 * The walk reaches whatever nests inside (`properties`, `anyOf`, `$defs`, a place of its own a
 * `$ref` points at) and stops at data: what `default`, `const`, `enum` and the examples hold
 * comes out as it was written.
 */
export function fixedForGeneration(schema: unknown, rng: () => number): unknown {
    return fixed(schema, false, rng);
}

/** `named` says the keys of this record are names, a property `items` among them, not keywords. */
function fixed(node: unknown, named: boolean, rng: () => number): unknown {
    if (Array.isArray(node)) {
        return node.map((entry) => fixed(entry, false, rng));
    }

    if (!isRecord(node)) {
        return node;
    }

    // Defined, not assigned: a key `__proto__` stays a key instead of becoming a prototype.
    const written: Record<string, unknown> = Object.fromEntries(
        schemaEntriesOf(node, named).map((entry) => [
            entry.key,
            entry.data ? entry.value : fixed(entry.value, entry.named, rng),
        ]),
    );

    return named ? written : answered(written, rng);
}

/** The two fixes, over the keywords of one schema. */
function answered(written: Record<string, unknown>, rng: () => number): Record<string, unknown> {
    if (typeof written['pattern'] === 'string' && drawsNothing(written, written['pattern'])) {
        const drawn = drawnValue(written['pattern'], rng, boundsOf(written));

        if (drawn === undefined) {
            // A pattern that is no regex, or one that cannot be drawn, says nothing the engine
            // can follow: it goes, and the type it sits on answers.
            delete written['pattern'];
        } else {
            written['const'] = drawn;
        }
    }

    if (Array.isArray(written['items'])) {
        written['prefixItems'] = written['items'];
        written['items'] = written['additionalItems'] ?? false;
    }

    return written;
}

/** A `pattern` is answered only where nothing more specific already says what the value is. */
function drawsNothing(written: Record<string, unknown>, pattern: string): boolean {
    return (
        written['const'] === undefined && written['enum'] === undefined && !LOOKAROUND.test(pattern)
    );
}

function boundsOf(written: Record<string, unknown>): Bounds {
    const { maxLength, minLength } = written;

    return {
        min: typeof minLength === 'number' ? minLength : 0,
        max: typeof maxLength === 'number' ? maxLength : Infinity,
    };
}

function drawnValue(pattern: string, rng: () => number, bounds: Bounds): string | undefined {
    if (UNICODE_CLASS.test(pattern)) {
        return undefined;
    }

    try {
        const drawn = new RandExp(pattern);

        drawn.randInt = (from, to) => from + Math.floor(rng() * (to - from + 1));

        if (bounds.min > 0 || bounds.max < Infinity) {
            drawn.max = Math.min(bounds.max, Math.max(REPEATS, bounds.min * 2));
        }

        return fitting(drawn, bounds);
    } catch {
        return undefined;
    }
}

/** A value of the length asked, when one of the draws has it; else the first one drawn. */
function fitting(drawn: RandExp, { min, max }: Bounds): string {
    const fits = (value: string): boolean => {
        const length = Array.from(value).length;

        return length >= min && length <= max;
    };

    const first = drawn.gen();
    let value = first;

    for (let draws = 1; !fits(value) && draws < DRAWS; draws += 1) {
        value = drawn.gen();
    }

    return fits(value) ? value : first;
}
