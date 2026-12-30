import { leadingLookaheads } from '../compile-schema/leading-lookaheads.js';
import { schemaEntriesOf } from '../schema-strictness/schema-spots.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { boundsOf, DRAWS, drawnPattern } from './drawn-pattern.js';
import { clashingLeftOut, conditionKept, containedPlaced } from './engine-shapes.js';
import { capFloors } from './sample-bounds.js';

/** A regex that draws nothing: past its start it looks ahead or behind, and is not inverted. */
const LOOKAROUND = /\(\?[<!=]/;

/** A format the engine answers with text of another shape, drawn from a pattern instead. */
const PATTERN_OF_FORMAT = new Map<unknown, string>([
    ['byte', '^(?:[A-Za-z0-9+/]{4}){1,6}$'],
    // The engine writes a duration of no days at all, which is none.
    ['duration', '^P(?:[1-9]D|[1-9]W|[1-9]M|T[1-9]H|T[1-5]M)$'],
]);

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

    return named ? written : answered(written, node['items'], rng);
}

/** A format written without a pattern of its own takes the one the engine needs. */
function shaped(written: Record<string, unknown>): void {
    const pattern = PATTERN_OF_FORMAT.get(written['format']);

    if (pattern !== undefined) {
        written['pattern'] ??= pattern;
    }
}

/** Whether `minItems` asks for more items than the ones a list of schemas names. */
function asksPast(written: Record<string, unknown>, named: unknown): boolean {
    const least = written['minItems'];

    return typeof least === 'number' && least > (Array.isArray(named) ? named.length : 0);
}

/**
 * The tuple of draft-07 written as 2020-12 writes it, and an item past it only when `minItems`
 * asks for one: the engine draws none where `items` says nothing.
 */
function listed(written: Record<string, unknown>): void {
    const { items } = written;

    if (Array.isArray(items)) {
        written['prefixItems'] = items;
        written['items'] = written['additionalItems'] ?? (asksPast(written, items) ? {} : false);

        return;
    }

    if (items === undefined && asksPast(written, written['prefixItems'])) {
        written['items'] = {};
    }
}

/**
 * The engine asks `in` whether a required key is described, and every object answers yes for the
 * names it inherits: those are described here, or the body comes out without them.
 */
function inheritedDescribed(written: Record<string, unknown>): void {
    const { properties, required } = written;
    const described = isRecord(properties) ? properties : {};
    const missing = (Array.isArray(required) ? (required as unknown[]) : []).filter(
        (key): key is string =>
            typeof key === 'string' && key in Object.prototype && !Object.hasOwn(described, key),
    );

    if (missing.length > 0) {
        written['properties'] = {
            ...described,
            ...Object.fromEntries(missing.map((key) => [key, {}])),
        };
    }
}

/**
 * A list of items that may not repeat, each drawn from one pattern: the single value written for
 * the pattern would fill the list with itself, so the items draw from several. `stated` is the
 * items as the schema wrote them: a `const` of their own stays theirs.
 */
function varied(written: Record<string, unknown>, stated: unknown, rng: () => number): void {
    const { items, uniqueItems, minItems } = written;

    if (uniqueItems !== true || !isRecord(items) || !isRecord(stated) || 'const' in stated) {
        return;
    }

    const { const: single, pattern, ...rest } = items;

    if (single !== undefined && typeof pattern === 'string') {
        const floor = typeof minItems === 'number' ? minItems : 0;
        const drawn = Array.from({ length: Math.max(DRAWS, floor * 2) }, () =>
            drawnPattern(pattern, rng, boundsOf(items)),
        );

        written['items'] = { ...rest, pattern, enum: [...new Set(drawn)] };
    }
}

/**
 * A `oneOf` of one branch says what an `anyOf` of it says, and the engine only fills the optional
 * properties of the second.
 */
function alone(written: Record<string, unknown>): void {
    const { oneOf, anyOf } = written;

    if (Array.isArray(oneOf) && oneOf.length === 1 && anyOf === undefined) {
        written['anyOf'] = oneOf;
        delete written['oneOf'];
    }
}

/** The fixes, over the keywords of one schema. */
function answered(
    written: Record<string, unknown>,
    items: unknown,
    rng: () => number,
): Record<string, unknown> {
    capFloors(written);
    alone(written);
    shaped(written);

    if (typeof written['pattern'] === 'string' && drawsNothing(written, written['pattern'])) {
        const drawn = drawnPattern(written['pattern'], rng, boundsOf(written));

        if (drawn === undefined) {
            // A pattern that is no regex, or one that cannot be drawn, says nothing the engine
            // can follow: it goes, and the type it sits on answers.
            delete written['pattern'];
        } else {
            written['const'] = drawn;
        }
    }

    listed(written);
    containedPlaced(written);
    conditionKept(written);
    clashingLeftOut(written);
    varied(written, items, rng);
    inheritedDescribed(written);

    return written;
}

/** A `pattern` is answered only where nothing more specific already says what the value is. */
function drawsNothing(written: Record<string, unknown>, pattern: string): boolean {
    return (
        written['const'] === undefined &&
        written['enum'] === undefined &&
        !LOOKAROUND.test(leadingLookaheads(pattern).rest)
    );
}
