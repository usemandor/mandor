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

function mapped(value: unknown, map: MapText): unknown {
    if (Array.isArray(value)) {
        const next = value.map((each) => mapped(each, map));

        return next.every((each, at) => each === value[at]) ? value : next;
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
