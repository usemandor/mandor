import {
    expandedSchemas,
    matches,
    objectsOf,
    readSchema,
    recordOf,
    stepOf,
    type SchemaObject,
} from '../instance-assist/schema-tree.js';
import { schemaOf, type CompiledSchema } from '../compiled-schema/compiled-schema.js';
import { valueNestsTooDeep } from '../json-nesting/json-nesting.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { appliedTo } from './applied-to.js';
import { variantCheck, type Meets } from './variant-check.js';

/** The walk of one value: the document, and the fields found, one per place of the value. */
type Walk = { root: SchemaObject; meets: Meets; found: Map<string, string> };

/** Where the walk stands: its pointer, and the same with no index, which items share. */
type Spot = { pointer: string; place: string };

function escaped(key: string): string {
    return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

/** A keyword that admits a field the schema does not name: written `true`, or with a schema. */
function admits(keyword: unknown): boolean {
    return keyword === true || isRecord(keyword);
}

function names(schema: SchemaObject, key: string): boolean {
    return (
        Object.hasOwn(recordOf(schema['properties']), key) ||
        admits(schema['additionalProperties']) ||
        admits(schema['unevaluatedProperties']) ||
        Object.keys(recordOf(schema['patternProperties'])).some((pattern) => matches(pattern, key))
    );
}

/** An object no schema gives a property to is a free map, and none of its fields is missing. */
function documented(schemas: readonly SchemaObject[], key: string): boolean {
    const shaped = schemas.some((schema) => isRecord(schema['properties']));

    return !shaped || schemas.some((schema) => names(schema, key));
}

function remember(walk: Walk, { place, pointer }: Spot): void {
    if (!walk.found.has(place)) {
        walk.found.set(place, pointer);
    }
}

function walkList(walk: Walk, schemas: SchemaObject[], list: unknown[], at: Spot): void {
    list.forEach((each, index) => {
        const next = { pointer: `${at.pointer}/${String(index)}`, place: `${at.place}/*` };

        walkValue(
            walk,
            schemas.flatMap((schema) => stepOf(schema, index)),
            each,
            next,
        );
    });
}

function walkObject(walk: Walk, schemas: SchemaObject[], object: object, at: Spot): void {
    for (const [key, each] of Object.entries(object)) {
        const step = escaped(key);
        const next = { pointer: `${at.pointer}/${step}`, place: `${at.place}/${step}` };

        if (!documented(schemas, key)) {
            remember(walk, next);
            continue;
        }

        walkValue(
            walk,
            schemas.flatMap((schema) => stepOf(schema, key)),
            each,
            next,
        );
    }
}

function walkValue(walk: Walk, schemas: SchemaObject[], value: unknown, at: Spot): void {
    const here = expandedSchemas(walk.root, schemas, appliedTo(value, walk.meets));

    if (Array.isArray(value)) {
        walkList(walk, here, value, at);

        return;
    }

    if (isRecord(value)) {
        walkObject(walk, here, value, at);
    }
}

/**
 * The pointer of each field of the value that no part of the schema names, the first of each
 * place when items repeat it. What the schema admits on purpose is not one of them, and neither
 * is a field of an object the schema gives no property to.
 */
export function undocumentedFields(schema: CompiledSchema, value: unknown): string[] {
    const root = readSchema(schema.source);
    const read = schemaOf(schema);

    if (root === undefined || read === undefined || valueNestsTooDeep(value)) {
        return [];
    }

    const walk: Walk = { root, meets: variantCheck(root, read.node), found: new Map() };

    walkValue(walk, objectsOf(root), value, { pointer: '', place: '' });

    return [...walk.found.values()];
}
