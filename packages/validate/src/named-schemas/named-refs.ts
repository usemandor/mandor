import { allSpotsOf, type SchemaSpot } from '../schema-strictness/schema-spots.js';

/** A `$ref` that calls another schema by its name: no path and no fragment. */
const NAME = /^[\w-][\w.-]*$/;

export type NamedRef = SchemaSpot & { name: string };

/**
 * The `$ref`s of a schema that call another by name, each with the schema that writes it. One
 * that names an `$id` of its own document is a reference of that document, not a name.
 */
export function namedRefsOf(schema: unknown): NamedRef[] {
    const spots = allSpotsOf(schema);
    const ids = new Set(spots.map((spot) => spot.schema['$id']));

    return spots.flatMap((spot) => {
        const name = spot.schema['$ref'];
        const isName = typeof name === 'string' && NAME.test(name) && !ids.has(name);

        return isName ? [{ ...spot, name }] : [];
    });
}
