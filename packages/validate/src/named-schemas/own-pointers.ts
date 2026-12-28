import { childSpotsOf, type SchemaSpot } from '../schema-strictness/schema-spots.js';

/** A pointer into the document that writes it. */
const OWN_POINTER = /^#(?=$|\/)/;

/**
 * Writes the own pointers of a schema as they read once it sits at `base` of another document.
 * A schema inside it that has an `$id` of its own keeps counting from itself.
 */
export function pointInto(schema: Record<string, unknown>, base: string): void {
    const pending: SchemaSpot[] = [{ path: [], schema, inPlace: false }];

    for (const spot of pending) {
        const { $ref } = spot.schema;

        if (typeof $ref === 'string') {
            spot.schema['$ref'] = $ref.replace(OWN_POINTER, base);
        }

        pending.push(...childSpotsOf(spot).filter((each) => !('$id' in each.schema)));
    }
}
