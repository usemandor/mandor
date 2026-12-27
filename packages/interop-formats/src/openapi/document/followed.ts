import { asRecord } from './node-access.js';
import { pointerOf } from './schema-walk.js';

/**
 * A node with the references that stand for it followed inside `root`; one that leads back to
 * itself stays where the loop closes.
 */
export function followed(
    node: Record<string, unknown>,
    root: Record<string, unknown>,
    seen = new Set<unknown>(),
): Record<string, unknown> {
    const reference = node['$ref'];
    const steps = typeof reference === 'string' ? pointerOf(reference) : undefined;

    if (steps === undefined || seen.has(reference)) {
        return node;
    }

    const target = steps.reduce<unknown>((at, step) => asRecord(at)[step], root);

    return followed(asRecord(target), root, seen.add(reference));
}

/** What a schema says of each of its properties, wherever its own definitions say it. */
export function propertiesOf(
    schema: Record<string, unknown>,
): (name: string) => Record<string, unknown> {
    const properties = asRecord(followed(schema, schema)['properties']);

    return (name) => followed(asRecord(properties[name]), schema);
}

/** The names of the properties a schema declares. */
export function propertyNames(schema: Record<string, unknown>): string[] {
    return Object.keys(asRecord(followed(schema, schema)['properties']));
}
