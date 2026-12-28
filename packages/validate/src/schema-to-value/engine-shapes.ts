import { isRecord } from '../validate-value/schema-issue.js';

// What the engine loses when it reads two keywords of one schema, written in the form it keeps.
// Only the copy it draws from changes: the verdict reads the schema as it was written.

/**
 * `if`, `then` and `else` moved into an `allOf`: the engine drops them when it merges the schema
 * into a branch of a `oneOf` or an `anyOf`, and keeps an `allOf`.
 */
export function conditionKept(written: Record<string, unknown>): void {
    const { if: condition, then, else: otherwise, allOf, anyOf, oneOf, not } = written;

    if (
        condition === undefined ||
        anyOf !== undefined ||
        oneOf !== undefined ||
        not !== undefined
    ) {
        return;
    }

    written['allOf'] = [
        ...(Array.isArray(allOf) ? (allOf as unknown[]) : []),
        {
            if: condition,
            ...(then === undefined ? {} : { then }),
            ...(otherwise === undefined ? {} : { else: otherwise }),
        },
    ];
    delete written['if'];
    delete written['then'];
    delete written['else'];
}

/**
 * What `contains` asks, written into the tuple: the engine puts it anywhere in the list, over an
 * item the tuple names. It goes in items of its own after the tuple, or, where the list has no
 * room for more, over a position that can be of it.
 */
export function containedPlaced(written: Record<string, unknown>): void {
    const { prefixItems, contains, minContains } = written;

    if (!Array.isArray(prefixItems) || contains === undefined) {
        return;
    }

    const times = typeof minContains === 'number' ? minContains : 1;

    if (!appended(written, prefixItems, times)) {
        overlaid(written, prefixItems);
    }

    delete written['contains'];
    delete written['minContains'];
    delete written['maxContains'];
}

/** Whether the list had room past its tuple for what it contains. */
function appended(
    written: Record<string, unknown>,
    tuple: readonly unknown[],
    times: number,
): boolean {
    const { contains, items, minItems, maxItems } = written;
    const held = items === undefined ? contains : { allOf: [items, contains] };
    const named = [...tuple, ...Array.from({ length: times }, () => held)];

    if (items === false || (typeof maxItems === 'number' && maxItems < named.length)) {
        return false;
    }

    written['prefixItems'] = named;
    written['minItems'] = Math.max(typeof minItems === 'number' ? minItems : 0, named.length);

    return true;
}

function overlaid(written: Record<string, unknown>, tuple: readonly unknown[]): void {
    const { contains } = written;
    const room = tuple.findIndex((position) => !apart(position, contains));

    written['prefixItems'] = tuple.map((position, index) =>
        index === room ? { allOf: [position, contains] } : position,
    );
}

/**
 * An optional property whose name also falls under a pattern of another type is left out: no
 * value is of both, and the object stands without it.
 */
export function clashingLeftOut(written: Record<string, unknown>): void {
    const { properties, patternProperties, required } = written;

    if (!isRecord(properties) || !isRecord(patternProperties)) {
        return;
    }

    const owed: unknown[] = Array.isArray(required) ? required : [];
    const patterns = Object.entries(patternProperties);

    written['properties'] = Object.fromEntries(
        Object.entries(properties).map(([name, schema]) => {
            const clashes =
                !owed.includes(name) &&
                patterns.some(([pattern, other]) => names(pattern, name) && apart(schema, other));

            return [name, clashes ? false : schema];
        }),
    );
}

function names(pattern: string, name: string): boolean {
    try {
        return new RegExp(pattern, 'u').test(name);
    } catch {
        return false;
    }
}

/** Whether the two schemas name types, and none of one is a type of the other. */
function apart(one: unknown, other: unknown): boolean {
    const mine = typesOf(one);
    const theirs = typesOf(other);

    return mine.length > 0 && theirs.length > 0 && !mine.some((type) => theirs.includes(type));
}

/** A type that is a narrower reading of another. */
const WIDER = new Map<unknown, string>([['integer', 'number']]);

/** The types a schema says its values are of; empty when it says none. A whole number is a number. */
function typesOf(schema: unknown): string[] {
    if (!isRecord(schema)) {
        return [];
    }

    const { type, const: single, enum: listed } = schema;
    const values: unknown[] = Array.isArray(listed) ? listed : [];
    const written: unknown[] = single === undefined ? values.map(typeOf) : [typeOf(single)];
    const stated: unknown[] = type === undefined ? written : [type].flat();

    return stated.map((each) => WIDER.get(each) ?? String(each));
}

function typeOf(value: unknown): string {
    if (value === null) {
        return 'null';
    }

    return Array.isArray(value) ? 'array' : typeof value;
}
