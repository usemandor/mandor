import { scanTemplate } from '@mandor/schema';

import { exactJsonText } from '../format/exact-json-text.js';
import { ExactNumber } from '../format/exact-number.js';
import { isRecord } from '../ir/is-record.js';

/** How deep a schema that points at itself is followed. */
const MAX_DEPTH = 32;

/** Where a walk down a schema is: the whole of it, which its references read, and how deep. */
export type Walk = { root: Record<string, unknown>; depth: number };

type Holds = (value: unknown, schema: unknown, walk: Walk) => boolean;

/** Whether a walk goes deeper than any schema that does not point at itself. */
export function isTooDeep({ depth }: Walk): boolean {
    return depth > MAX_DEPTH;
}

/** Whether a `{{name}}` is left anywhere in the value. */
export function holdsVariable(value: unknown): boolean {
    if (typeof value === 'string') {
        return scanTemplate(value).some(({ kind }) => kind === 'variable');
    }

    return typeof value === 'object' && value !== null && Object.values(value).some(holdsVariable);
}

/**
 * The reference and `allOf` must all hold; of `anyOf` and `oneOf`, one is enough, but only one the
 * value belongs to: a branch ruled out by what is written says nothing of the variables.
 */
export function composed(
    value: unknown,
    schema: Record<string, unknown>,
    walk: Walk,
    holds: Holds,
): boolean {
    const referred = schema['$ref'] === undefined ? [] : [targetOf(walk.root, schema['$ref'])];
    const every = [...referred, ...listOf(schema['allOf'])];
    const some = [listOf(schema['anyOf']), listOf(schema['oneOf'])];

    return (
        every.every((each) => holds(value, each, walk)) &&
        some.every(
            (any) =>
                any.length === 0 ||
                any.some((each) => fits(value, each, walk) && holds(value, each, walk)),
        )
    );
}

/** Whether what the value holds that no variable will change fits the schema. */
export function fits(value: unknown, schema: unknown, walk: Walk): boolean {
    if (schema === false || isTooDeep(walk)) {
        return false;
    }

    if (!isRecord(schema) || (typeof value === 'string' && holdsVariable(value))) {
        return true;
    }

    const deeper = { ...walk, depth: walk.depth + 1 };

    return (
        typesOf(value).some((type) => allows(schema, type)) &&
        isNamed(value, schema) &&
        fitsWithin(value, schema, deeper) &&
        composed(value, schema, deeper, fits)
    );
}

function typesOf(value: unknown): string[] {
    if (value === null) {
        return ['null'];
    }

    if (Array.isArray(value)) {
        return ['array'];
    }

    if (value instanceof ExactNumber || Number.isInteger(value)) {
        return ['integer', 'number'];
    }

    return [typeof value];
}

/** Whether a `const` or an `enum` names the value; one that still varies may be any of them. */
function isNamed(value: unknown, schema: Record<string, unknown>): boolean {
    const only = schema['const'] === undefined ? undefined : [schema['const']];

    return (
        holdsVariable(value) ||
        [only, schema['enum']].every(
            (named) =>
                !Array.isArray(named) ||
                named.some((each) => exactJsonText(each) === exactJsonText(value)),
        )
    );
}

/** The same for each item of a list and each key of an object, and the keys it demands. */
function fitsWithin(value: unknown, schema: Record<string, unknown>, walk: Walk): boolean {
    if (Array.isArray(value)) {
        return value.every((item) => fits(item, schema['items'], walk));
    }

    if (!isRecord(value) || value instanceof ExactNumber) {
        return true;
    }

    const properties = isRecord(schema['properties']) ? schema['properties'] : {};
    const others = schema['additionalProperties'];

    return (
        listOf(schema['required']).every((name) => Object.hasOwn(value, String(name))) &&
        Object.entries(value).every(([key, item]) => fits(item, properties[key] ?? others, walk))
    );
}

export function allows(schema: Record<string, unknown>, type: string): boolean {
    return schema['type'] === undefined || [schema['type']].flat().includes(type);
}

export function listOf(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

/** What a reference into the schema itself points at; any other one takes nothing. */
export function targetOf(root: Record<string, unknown>, reference: unknown): unknown {
    const text = String(reference);

    if (text !== '#' && !text.startsWith('#/')) {
        return false;
    }

    const found = text
        .split('/')
        .slice(1)
        .reduce<unknown>(
            (node, step) =>
                isRecord(node) ? node[step.replaceAll('~1', '/').replaceAll('~0', '~')] : undefined,
            root,
        );

    return found ?? false;
}
