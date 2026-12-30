import { scanTemplate } from '@mandor/schema';

import { exactJsonText } from '../format/exact-json-text.js';
import { ExactNumber } from '../format/exact-number.js';
import { isRecord } from '../ir/is-record.js';

/** How deep a schema that points at itself is followed. */
const MAX_DEPTH = 32;

/** The keywords about what a text holds, which one with a `{{name}}` in it may break. */
const ON_TEXT = ['const', 'enum', 'format', 'pattern'] as const;

type Walk = { root: Record<string, unknown>; depth: number };

type Holds = (value: unknown, schema: unknown, walk: Walk) => boolean;

/**
 * The example a document may show: the value as it is, or nothing when a variable nobody
 * resolved leaves it breaking its own schema, which would make the document say something false.
 */
export function writableExample(
    value: unknown,
    schema: Record<string, unknown> | undefined,
): unknown {
    return schema === undefined || takes(value, schema, { root: schema, depth: 0 })
        ? value
        : undefined;
}

function holdsVariable(value: unknown): boolean {
    if (typeof value === 'string') {
        return scanTemplate(value).some(({ kind }) => kind === 'variable');
    }

    return typeof value === 'object' && value !== null && Object.values(value).some(holdsVariable);
}

/** Whether the schema takes what the value holds, as far as its variables are concerned. */
function takes(value: unknown, schema: unknown, walk: Walk): boolean {
    if (!holdsVariable(value)) {
        return true;
    }

    if (!isRecord(schema)) {
        return schema !== false;
    }

    if (walk.depth > MAX_DEPTH) {
        return false;
    }

    const deeper = { ...walk, depth: walk.depth + 1 };

    return composed(value, schema, deeper, takes) && takesOwn(value, schema, deeper);
}

/**
 * The reference and `allOf` must all hold; of `anyOf` and `oneOf`, one is enough, but only one the
 * value belongs to: a branch ruled out by what is written says nothing of the variables.
 */
function composed(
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
function fits(value: unknown, schema: unknown, walk: Walk): boolean {
    if (schema === false || walk.depth > MAX_DEPTH) {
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

/** What the schema asks itself, by the shape of the value. */
function takesOwn(value: unknown, schema: Record<string, unknown>, walk: Walk): boolean {
    if (typeof value === 'string') {
        return (
            allows(schema, 'string') &&
            ON_TEXT.every((word) => schema[word] === undefined) &&
            fitsLength(value, schema)
        );
    }

    if (Array.isArray(value)) {
        return allows(schema, 'array') && value.every((item) => takes(item, schema['items'], walk));
    }

    const properties = isRecord(schema['properties']) ? schema['properties'] : {};

    return (
        allows(schema, 'object') &&
        Object.entries(value as object).every(([key, item]) =>
            takes(item, properties[key] ?? schema['additionalProperties'], walk),
        )
    );
}

/** A `{{name}}` is shown as written, so a length is of that text, counted in code points. */
function fitsLength(text: string, { minLength, maxLength }: Record<string, unknown>): boolean {
    const length = text.match(/./gsu)?.length ?? 0;
    const short = typeof minLength === 'number' && length < minLength;
    const long = typeof maxLength === 'number' && length > maxLength;

    return !short && !long;
}

function allows(schema: Record<string, unknown>, type: string): boolean {
    return schema['type'] === undefined || [schema['type']].flat().includes(type);
}

function listOf(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

/** What a reference into the schema itself points at; any other one takes nothing. */
function targetOf(root: Record<string, unknown>, reference: unknown): unknown {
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
