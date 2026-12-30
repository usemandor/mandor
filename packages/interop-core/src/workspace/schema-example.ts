import { isRecord } from '../ir/is-record.js';

import { fits, holdsVariable, isTooDeep, listOf, targetOf, type Walk } from './variable-schema.js';

/** The schema at one place and all it composes that the value belongs to, the nearest first. */
function said(value: unknown, schema: unknown, walk: Walk): Record<string, unknown>[] {
    if (!isRecord(schema) || isTooDeep(walk)) {
        return [];
    }

    const deeper = { ...walk, depth: walk.depth + 1 };
    const referred = schema['$ref'] === undefined ? [] : [targetOf(walk.root, schema['$ref'])];
    const branches = [...listOf(schema['anyOf']), ...listOf(schema['oneOf'])];
    const own = branches.filter((each) => fits(value, each, deeper));
    const composed = [...referred, ...listOf(schema['allOf']), ...own];

    return [schema, ...composed.flatMap((each) => said(value, each, deeper))];
}

/** The first example the schema of a place brings, in a list or alone. */
function firstExample(places: readonly Record<string, unknown>[]): { value: unknown } | undefined {
    for (const { examples, example } of places) {
        const value: unknown = listOf(examples)[0] ?? example;

        if (value !== undefined) {
            return { value };
        }
    }

    return undefined;
}

function itemsOf(places: readonly Record<string, unknown>[]): unknown {
    return places.map(({ items }) => items).find(isRecord);
}

function propertyOf(places: readonly Record<string, unknown>[], key: string): unknown {
    const named = places.map(({ properties }) => (isRecord(properties) ? properties[key] : null));

    return (
        named.find(isRecord) ?? places.map((each) => each['additionalProperties']).find(isRecord)
    );
}

/** The example the schema itself shows of a value, when it brings one. */
export function schemaExample(
    value: unknown,
    schema: Record<string, unknown>,
): { value: unknown } | undefined {
    return firstExample(said(value, schema, { root: schema, depth: 0 }));
}

/**
 * The value with each text that keeps a variable told as the first example of its schema, where it
 * brings one; the same value when nothing changed.
 */
export function withSchemaExamples(value: unknown, schema: Record<string, unknown>): unknown {
    return filled(value, schema, { root: schema, depth: 0 });
}

function filled(value: unknown, schema: unknown, walk: Walk): unknown {
    if (!holdsVariable(value)) {
        return value;
    }

    const places = said(value, schema, walk);
    const deeper = { ...walk, depth: walk.depth + 1 };

    if (typeof value === 'string') {
        const shown = firstExample(places);

        return shown === undefined ? value : shown.value;
    }

    if (Array.isArray(value)) {
        const items = itemsOf(places);

        return unlessSame(
            value,
            value.map((item) => filled(item, items, deeper)),
        );
    }

    const entries = Object.entries(value as object);
    const next = entries.map(([key, item]): [string, unknown] => [
        key,
        filled(item, propertyOf(places, key), deeper),
    ]);
    const same = entries.every(([, item], index) => item === next[index]?.[1]);

    return same ? value : Object.fromEntries(next);
}

function unlessSame(value: unknown[], next: unknown[]): unknown[] {
    return value.every((item, index) => item === next[index]) ? value : next;
}
