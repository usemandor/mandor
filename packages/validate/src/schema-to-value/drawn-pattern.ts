import RandExp from 'randexp';

import { spelledClasses } from './spelled-classes.js';

/** How many values are drawn of a pattern before settling for one of another length. */
export const DRAWS = 50;

/** How far an open repetition goes when the schema bounds the length, as `randexp` goes by itself. */
const REPEATS = 100;

/** The last code `randexp` draws from by itself. */
const PRINTABLE = 126;

/** The length `minLength` and `maxLength` ask of a string. */
export type Bounds = { min: number; max: number };

export function boundsOf(written: Record<string, unknown>): Bounds {
    const { maxLength, minLength } = written;

    return {
        min: typeof minLength === 'number' ? minLength : 0,
        max: typeof maxLength === 'number' ? maxLength : Infinity,
    };
}

/**
 * A string that meets a pattern, drawn with the seed of the sample; none when the pattern is no
 * regex, or one that cannot be drawn.
 */
export function drawnPattern(
    pattern: string,
    rng: () => number,
    bounds: Bounds,
): string | undefined {
    try {
        const spelled = spelledClasses(pattern);

        if (spelled === undefined) {
            return undefined;
        }

        const drawn = new RandExp(spelled);

        drawn.randInt = (from, to) => from + Math.floor(rng() * (to - from + 1));
        reach(drawn, spelled);

        if (bounds.min > 0 || bounds.max < Infinity) {
            drawn.max = Math.min(bounds.max, Math.max(REPEATS, bounds.min * 2));
        }

        return fitting(drawn, bounds);
    } catch {
        return undefined;
    }
}

/** A class is drawn from printable ASCII only, unless the range is told of what else it names. */
function reach(drawn: RandExp, pattern: string): void {
    for (const each of pattern) {
        const code = each.charCodeAt(0);

        if (code > PRINTABLE) {
            drawn.defaultRange.add(code);
        }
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
