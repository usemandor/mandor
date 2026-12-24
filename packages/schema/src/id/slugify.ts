import { IdError } from './id-error.js';
import { MAX_NEW_SEGMENT_LENGTH } from './segment.js';
import { SEGMENT } from './segment-pattern.js';

/** What an id may hold besides the hyphen: the letters and digits of `SEGMENT`, and marks. */
const NOT_IN_ID = /[^\p{Ll}\p{Lm}\p{Lo}\p{M}\p{Nd}]+/gu;

const LATIN_OR_DIGIT = /^[a-z0-9]+$/i;

const BYTES = new TextEncoder();

/**
 * The next suffix to try for each base, by the set of ids it is told apart in. An import of
 * thousands of requests of one name would otherwise walk every suffix already given on each one.
 */
const NEXT_SUFFIX = new WeakMap<ReadonlySet<string>, Map<string, number>>();

/**
 * Derives the initial id from the visible name. Ids already in use are passed in `taken`
 * and get a numeric suffix, so two workspaces named alike never collide. A caller that claims
 * many ids in one place passes the set it keeps, which is read as it is, never copied.
 */
export function slugify(name: string, taken: readonly string[] | ReadonlySet<string> = []): string {
    const base = slugBase(name);
    const occupied: ReadonlySet<string> = taken instanceof Set ? taken : new Set(taken);

    if (SEGMENT.test(base) && !occupied.has(base)) {
        return base;
    }

    return freeSuffix(base, occupied);
}

function slugBase(name: string): string {
    const slug = Array.from(name.normalize('NFC'), plainLetter)
        .join('')
        .toLowerCase()
        .normalize('NFC')
        .replace(NOT_IN_ID, '-')
        .replace(/^-+|-+$/g, '');

    if (slug === '') {
        throw new IdError(name);
    }

    return withinBytes(slug, MAX_NEW_SEGMENT_LENGTH);
}

/**
 * A letter that is a Latin letter or digit under its accent or its width (`ñ`, `Ｐ`, `①`)
 * becomes that plain letter, as it always has; a letter of another alphabet stays as it is,
 * since stripping its marks would turn it into another letter (`が` is not `か`).
 */
function plainLetter(letter: string): string {
    const bare = letter.normalize('NFKD').replace(/\p{M}/gu, '');

    return LATIN_OR_DIGIT.test(bare) ? bare : letter;
}

/** The longest start of the id that fits the bytes, never cutting a letter in two. */
function withinBytes(id: string, budget: number): string {
    let used = 0;
    let kept = '';

    for (const letter of id) {
        used += BYTES.encode(letter).length;

        if (used > budget) {
            break;
        }

        kept += letter;
    }

    return kept;
}

function freeSuffix(base: string, occupied: ReadonlySet<string>): string {
    const next = nextSuffixes(occupied);
    let counter = next.get(base) ?? 2;
    let candidate = suffixed(base, counter);

    while (occupied.has(candidate)) {
        counter += 1;
        candidate = suffixed(base, counter);
    }

    next.set(base, counter);

    return candidate;
}

function nextSuffixes(occupied: ReadonlySet<string>): Map<string, number> {
    const known = NEXT_SUFFIX.get(occupied);

    if (known !== undefined) {
        return known;
    }

    const next = new Map<string, number>();

    NEXT_SUFFIX.set(occupied, next);

    return next;
}

function suffixed(base: string, counter: number): string {
    const suffix = `-${String(counter)}`;

    return `${withinBytes(base, MAX_NEW_SEGMENT_LENGTH - suffix.length)}${suffix}`;
}
