import { type JSONPath, parse } from 'jsonc-parser';

import { isRecord } from '../validate-value/schema-issue.js';

import { allSpotsOf, type SchemaSpot } from '../schema-strictness/schema-spots.js';

/** A `$ref` that calls another schema by its name: no path and no fragment. */
const NAME = /^[\w-][\w.-]*$/;

export type NamedRef = SchemaSpot & { name: string };

/**
 * Whether a bare reference reaches an `$id` of its document: written whole, or read against the
 * address above it, which leaves the reference as the last segment of the `$id`.
 */
function reachesAnId(ids: readonly string[], name: string): boolean {
    return ids.some((id) => id === name || id.endsWith(`/${name}`));
}

/**
 * The `$ref`s of a schema that call another by name, each with the schema that writes it. One
 * that reaches an `$id` of its own document is a reference of that document, not a name.
 */
export function namedRefsOf(schema: unknown): NamedRef[] {
    const spots = allSpotsOf(schema);
    const ids = spots.flatMap((spot) => {
        const id = spot.schema['$id'];

        return typeof id === 'string' ? [id] : [];
    });

    return spots.flatMap((spot) => {
        const name = spot.schema['$ref'];
        const isName = typeof name === 'string' && NAME.test(name) && !reachesAnId(ids, name);

        return isName ? [{ ...spot, name }] : [];
    });
}

/** A place of a schema that writes the name of another, and where that value sits. */
export type NameWritten = { path: JSONPath; name: string };

/**
 * The names a discriminator maps its values to. No `$ref` says them, and they call a schema all
 * the same.
 */
function mappedNamesOf(schema: unknown): NameWritten[] {
    return allSpotsOf(schema).flatMap(({ path, schema: spot }) => {
        const discriminator = spot['discriminator'];
        const mapping = isRecord(discriminator) ? discriminator['mapping'] : undefined;

        return Object.entries(isRecord(mapping) ? mapping : {}).flatMap(([value, name]) =>
            typeof name === 'string' && NAME.test(name)
                ? [{ path: [...path, 'discriminator', 'mapping', value], name }]
                : [],
        );
    });
}

/** Where a schema text writes the name of another: its `$ref`s and what it maps. */
export function namesWritten(text: string): NameWritten[] {
    // Most schemas call nothing: those are not even read.
    if (!text.includes('"$ref"') && !text.includes('"mapping"')) {
        return [];
    }

    const schema: unknown = parse(text, [], { allowTrailingComma: true });
    const referred = namedRefsOf(schema).map(({ path, name }) => ({
        path: [...path, '$ref'],
        name,
    }));

    return [...referred, ...mappedNamesOf(schema)];
}

/** The names of these references, each once. */
export function namesOf(refs: readonly NamedRef[]): string[] {
    return [...new Set(refs.map(({ name }) => name))];
}

/** The names a schema text calls, each once. A text half written is read as far as it goes. */
export function namedRefsIn(text: string): string[] {
    return [...new Set(namesWritten(text).map((written) => written.name))];
}
