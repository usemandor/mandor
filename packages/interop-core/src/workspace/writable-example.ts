import { scanTemplate } from '@mandor/schema';

import { isRecord } from '../ir/is-record.js';

/** How deep a schema that points at itself is followed. */
const MAX_DEPTH = 32;

/** The keywords a text with a `{{name}}` in it may break. */
const ON_TEXT = ['const', 'enum', 'format', 'maxLength', 'minLength', 'pattern'] as const;

type Walk = { root: Record<string, unknown>; depth: number };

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

    return takesComposed(value, schema, deeper) && takesOwn(value, schema, deeper);
}

/** The reference and `allOf` must all take it; of `anyOf` and `oneOf`, one is enough. */
function takesComposed(value: unknown, schema: Record<string, unknown>, walk: Walk): boolean {
    const referred = schema['$ref'] === undefined ? [] : [targetOf(walk.root, schema['$ref'])];
    const every = [...referred, ...listOf(schema['allOf'])];
    const some = [listOf(schema['anyOf']), listOf(schema['oneOf'])];

    return (
        every.every((each) => takes(value, each, walk)) &&
        some.every((any) => any.length === 0 || any.some((each) => takes(value, each, walk)))
    );
}

/** What the schema asks itself, by the shape of the value. */
function takesOwn(value: unknown, schema: Record<string, unknown>, walk: Walk): boolean {
    if (typeof value === 'string') {
        return allows(schema, 'string') && ON_TEXT.every((word) => schema[word] === undefined);
    }

    if (Array.isArray(value)) {
        return allows(schema, 'array') && value.every((item) => takes(item, schema['items'], walk));
    }

    const properties = isRecord(schema['properties']) ? schema['properties'] : {};

    return (
        allows(schema, 'object') &&
        Object.entries(isRecord(value) ? value : {}).every(([key, item]) =>
            takes(item, properties[key] ?? schema['additionalProperties'], walk),
        )
    );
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
