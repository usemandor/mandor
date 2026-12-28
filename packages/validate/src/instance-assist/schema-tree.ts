import { parse, type JSONPath } from 'jsonc-parser';

import { nameRegex } from '../compile-schema/pattern-risk.js';
import { isRecord } from '../validate-value/schema-issue.js';

/** One schema object of a document. A boolean schema says nothing a writer could be offered. */
export type SchemaObject = Record<string, unknown>;

/** The keywords whose schemas all describe the same value, beside the one that holds them. */
const APPLICATORS = ['allOf', 'anyOf', 'oneOf', 'then', 'else'] as const;

/** Which of the schemas written in a schema it applies beside itself, references aside. */
export type Beside = (schema: SchemaObject) => SchemaObject[];

/** The keywords that point at a schema written elsewhere in the document. */
const REFERENCES = ['$ref', '$dynamicRef'] as const;

/** The schema document as a value, or nothing when it is no object. */
export function readSchema(text: string): SchemaObject | undefined {
    const value: unknown = parse(text, [], { allowTrailingComma: true });

    return isRecord(value) ? value : undefined;
}

/** The schema objects a keyword holds: one, a list of them, or none. */
export function objectsOf(value: unknown): SchemaObject[] {
    if (Array.isArray(value)) {
        const items: unknown[] = value;

        return items.filter(isRecord);
    }

    return isRecord(value) ? [value] : [];
}

/** A keyword that holds a map, read as one; anything else reads as an empty map. */
export function recordOf(value: unknown): SchemaObject {
    return isRecord(value) ? value : {};
}

/** One token of a JSON Pointer, as the key it names. */
function unescaped(token: string): string {
    try {
        return decodeURIComponent(token).replaceAll('~1', '/').replaceAll('~0', '~');
    } catch {
        return token;
    }
}

function stepInto(at: unknown, token: number | string): unknown {
    if (Array.isArray(at)) {
        const items: unknown[] = at;

        return items[Number(token)];
    }

    return recordOf(at)[token];
}

/** The value a path reaches inside another, or nothing when the path leaves it. */
export function valueAt(value: unknown, path: JSONPath): unknown {
    return path.reduce<unknown>(stepInto, value);
}

/** Every object of the document, the root first. */
function objectsIn(value: unknown): SchemaObject[] {
    if (Array.isArray(value)) {
        const items: unknown[] = value;

        return items.flatMap(objectsIn);
    }

    return isRecord(value) ? [value, ...Object.values(value).flatMap(objectsIn)] : [];
}

/** A URI as written, read against the `$id` of the document when it has one. */
function absolute(uri: string, base: unknown): string {
    return typeof base === 'string' && URL.canParse(uri, base) ? new URL(uri, base).href : uri;
}

/** The schema of the document a `$id` names, the document itself when it names none. */
function resourceOf(root: SchemaObject, id: string): SchemaObject | undefined {
    if (id === '') {
        return root;
    }

    const named = absolute(id, root['$id']);

    return objectsIn(root).find(
        ({ $id }) => typeof $id === 'string' && absolute($id, root['$id']) === named,
    );
}

/**
 * The schema a reference of the document reaches, inside it only: by pointer or by anchor, after
 * the `$id` it names if it names one.
 */
function targetOf(root: SchemaObject, reference: unknown): SchemaObject[] {
    if (typeof reference !== 'string') {
        return [];
    }

    const [id = '', fragment = ''] = reference.split('#');
    const resource = resourceOf(root, id);

    if (resource === undefined) {
        return [];
    }

    if (fragment.length === 0 || fragment.startsWith('/')) {
        const tokens = fragment.split('/').slice(1).map(unescaped);

        return objectsOf(valueAt(resource, tokens));
    }

    return objectsIn(resource).filter(
        (each) => each['$anchor'] === fragment || each['$dynamicAnchor'] === fragment,
    );
}

/** The schemas a schema refers to. */
export function referencedBy(root: SchemaObject, schema: SchemaObject): SchemaObject[] {
    return REFERENCES.flatMap((keyword) => targetOf(root, schema[keyword]));
}

/** Every schema of every applicator, whatever the value is. */
function everyApplicator(schema: SchemaObject): SchemaObject[] {
    return APPLICATORS.flatMap((keyword) => objectsOf(schema[keyword]));
}

function gather(
    root: SchemaObject,
    schema: SchemaObject,
    seen: Set<SchemaObject>,
    beside: Beside,
): void {
    if (seen.has(schema)) {
        return;
    }

    seen.add(schema);

    [...beside(schema), ...referencedBy(root, schema)].forEach((member) => {
        gather(root, member, seen, beside);
    });
}

/**
 * The schemas that describe one value: the ones given, and every schema they apply beside
 * themselves — through `allOf`, `anyOf`, `oneOf`, `then`, `else` and the references — each once.
 * Who holds the value says which of the written ones apply to it.
 */
export function expandedSchemas(
    root: SchemaObject,
    schemas: readonly SchemaObject[],
    beside: Beside = everyApplicator,
): SchemaObject[] {
    const seen = new Set<SchemaObject>();

    schemas.forEach((schema) => {
        gather(root, schema, seen, beside);
    });

    return [...seen];
}

/**
 * Whether a name falls under a pattern, read as the checker reads it: with `u` always, a pattern
 * built to backtrack never reached the linear engine, and a long name held the window.
 */
export function matches(pattern: string, key: string): boolean {
    return nameRegex(pattern)?.test(key) === true;
}

/** The schemas of one property: by name, by pattern, or the ones for any other property. */
function propertyOf(schema: SchemaObject, key: string): SchemaObject[] {
    const named = objectsOf(recordOf(schema['properties'])[key]);
    const patterned = Object.entries(recordOf(schema['patternProperties']))
        .filter(([pattern]) => matches(pattern, key))
        .flatMap(([, each]) => objectsOf(each));

    if (named.length + patterned.length > 0) {
        return [...named, ...patterned];
    }

    return objectsOf(schema['additionalProperties']);
}

/** The schemas by position of a tuple: `prefixItems`, or the list `items` of draft-07. */
function tupleOf(schema: SchemaObject): unknown[] {
    const { items, prefixItems } = schema;

    if (Array.isArray(items)) {
        const tuple: unknown[] = items;

        return tuple;
    }

    if (Array.isArray(prefixItems)) {
        const tuple: unknown[] = prefixItems;

        return tuple;
    }

    return [];
}

/** The schemas of one item: its place in the tuple, or the ones for the items past it. */
function itemOf(schema: SchemaObject, index: number): SchemaObject[] {
    const tuple = tupleOf(schema);

    if (index < tuple.length) {
        return objectsOf(tuple[index]);
    }

    return objectsOf(Array.isArray(schema['items']) ? schema['additionalItems'] : schema['items']);
}

export function stepOf(schema: SchemaObject, segment: JSONPath[number]): SchemaObject[] {
    if (typeof segment === 'number') {
        return itemOf(schema, segment);
    }

    return propertyOf(schema, segment);
}

/** The schemas that describe the value at a path of an instance, expanded. */
export function schemasAt(root: SchemaObject, path: JSONPath): SchemaObject[] {
    const reached = path.reduce<SchemaObject[]>(
        (schemas, segment) =>
            expandedSchemas(root, schemas).flatMap((schema) => stepOf(schema, segment)),
        [root],
    );

    return expandedSchemas(root, reached);
}
