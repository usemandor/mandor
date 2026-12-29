import { isRecord } from '../ir/is-record.js';

/** The keys whose text is a JSON Schema, wherever they sit: body, rows, examples, messages. */
const SCHEMA_KEYS: ReadonlySet<string> = new Set(['schema', 'bodySchema']);

/** The map an old file keeps beside its examples: every entry of it is a schema. */
const SCHEMA_MAP_KEY = 'responseSchemas';

type MapText = (text: string) => string;

/** What one key holds: a schema, a map of them, or anything that may hold one further down. */
function under(key: string, value: unknown, map: MapText): unknown {
    if (SCHEMA_KEYS.has(key) && typeof value === 'string') {
        return map(value);
    }

    if (key === SCHEMA_MAP_KEY && isRecord(value)) {
        return changed(value, (_key, each) => (typeof each === 'string' ? map(each) : each));
    }

    return mapped(value, map);
}

/** The record with each value as `map` answers for it; the very same one when none changes. */
function changed(
    record: Record<string, unknown>,
    map: (key: string, value: unknown) => unknown,
): Record<string, unknown> {
    const entries = Object.entries(record).map(([key, value]) => [key, map(key, value)] as const);
    const same = entries.every(([key, next]) => next === record[key]);

    return same ? record : Object.fromEntries(entries);
}

/** The list with each value as `map` answers for it; the very same one when none changes. */
function listed(list: unknown[], map: (value: unknown) => unknown): unknown[] {
    const next = list.map(map);

    return next.every((each, at) => each === list[at]) ? list : next;
}

function mapped(value: unknown, map: MapText): unknown {
    if (Array.isArray(value)) {
        return listed(value, (each) => mapped(each, map));
    }

    return isRecord(value) ? changed(value, (key, each) => under(key, each, map)) : value;
}

/**
 * What the workspace holds with every schema text in it replaced by what `map` answers, whatever
 * part of it the text sits in. What does not change stays the very same object.
 */
export function mapSchemaTexts<Value>(value: Value, map: MapText): Value {
    // Only schema texts are replaced, a string by a string: the shape is the one that came.
    return mapped(value, map) as Value;
}

/** Every schema text the value holds, in the order it holds them. */
export function schemaTextsIn(value: unknown): string[] {
    const found: string[] = [];

    mapSchemaTexts(value, (text) => {
        found.push(text);

        return text;
    });

    return found;
}

type Refer = (value: unknown, map: MapText) => unknown;

/** What an entry of `examples` says as it is: its call to a shared response names no model. */
const AS_WRITTEN: ReadonlySet<string> = new Set(['$ref']);

/** An entry of `examples`, whose own call stays. */
function answering(entry: unknown, map: MapText): unknown {
    return isRecord(entry)
        ? changed(entry, (key, each) => (AS_WRITTEN.has(key) ? each : referring(each, map)))
        : referring(entry, map);
}

/** What a key holds that is not read as any other: a call, and the examples of a request. */
const REFERRING_KEYS: ReadonlyMap<string, Refer> = new Map<string, Refer>([
    ['$ref', (value, map) => (typeof value === 'string' ? map(value) : referring(value, map))],
    [
        'examples',
        (value, map) =>
            Array.isArray(value)
                ? listed(value, (entry) => answering(entry, map))
                : referring(value, map),
    ],
]);

function referring(value: unknown, map: MapText): unknown {
    if (Array.isArray(value)) {
        return listed(value, (each) => referring(each, map));
    }

    return isRecord(value)
        ? changed(value, (key, each) => (REFERRING_KEYS.get(key) ?? referring)(each, map))
        : value;
}

/**
 * The same for each `$ref` of a schema kept as an object and not as a text, such as the headers
 * of a message: what it calls is replaced by what `map` answers.
 */
export function mapWrittenRefs<Value>(value: Value, map: MapText): Value {
    // Only the text of a reference is replaced, a string by a string: the shape is the one that came.
    return referring(value, map) as Value;
}

/** What each `$ref` of those objects calls, in the order the value holds them. */
export function writtenRefsIn(value: unknown): string[] {
    const found: string[] = [];

    mapWrittenRefs(value, (reference) => {
        found.push(reference);

        return reference;
    });

    return found;
}
