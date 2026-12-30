import { isRecord } from '../ir/is-record.js';

import { meets } from './example-meets.js';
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

/** What the levels above say of the place a walk has reached, the nearest first. */
type Above = readonly unknown[];

/**
 * The value with each text that keeps a variable told by an example, where one is brought: the
 * first of its own schema, or else what the nearest level above with an example says at its place,
 * in a list the item at its position or else the first. The same value when nothing changed.
 */
export function withSchemaExamples(value: unknown, schema: Record<string, unknown>): unknown {
    return filled(value, schema, { root: schema, depth: 0 }, []);
}

function filled(value: unknown, schema: unknown, walk: Walk, above: Above): unknown {
    if (!holdsVariable(value)) {
        return value;
    }

    const places = said(value, schema, walk);
    const own = firstExample(places);
    const deeper = { ...walk, depth: walk.depth + 1 };

    if (typeof value === 'string') {
        return toldText(
            value,
            own,
            above.filter((each) => tells(each, schema, walk)),
        );
    }

    const told = own === undefined ? above : [own.value, ...above];

    if (Array.isArray(value)) {
        const items = itemsOf(places);

        return unlessSame(
            value,
            value.map((item, index) => filled(item, items, deeper, itemsAt(told, index))),
        );
    }

    const entries = Object.entries(value as object);
    const next = entries.map(([key, item]): [string, unknown] => [
        key,
        filled(item, propertyOf(places, key), deeper, keysAt(told, key)),
    ]);
    const same = entries.every(([, item], index) => item === next[index]?.[1]);

    return same ? value : Object.fromEntries(next);
}

/** A variable is not told by another, nor by what its field does not take. */
function tells(example: unknown, schema: unknown, walk: Walk): boolean {
    return !holdsVariable(example) && meets(example, schema, walk);
}

function toldText(value: string, own: { value: unknown } | undefined, above: Above): unknown {
    if (own !== undefined) {
        return own.value;
    }

    return above.length === 0 ? value : above[0];
}

function itemsAt(above: Above, index: number): Above {
    return above
        .map(listOf)
        .flatMap((list) => (list.length > 0 ? [list[index < list.length ? index : 0]] : []));
}

function keysAt(above: Above, key: string): Above {
    return above.flatMap((each) => (isRecord(each) && Object.hasOwn(each, key) ? [each[key]] : []));
}

function unlessSame(value: unknown[], next: unknown[]): unknown[] {
    return value.every((item, index) => item === next[index]) ? value : next;
}
