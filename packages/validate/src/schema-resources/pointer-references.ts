import { allSpotsOf } from '../schema-strictness/schema-spots.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { type Resources, resourcesOf } from './schema-resources.js';

type Schema = Record<string, unknown>;

/** What the reference of a schema reaches, with the pointer that says it from the top. */
function reachedBy(resources: Resources, schema: Schema) {
    const [target] = resources.targetsOf(schema, schema['$ref']);
    const pointer = target && resources.pointerTo(target);

    return target !== undefined && pointer !== undefined ? { target, pointer } : undefined;
}

/** The schemas under one that were not read yet, marked read. */
function unreadUnder(schema: Schema, read: Set<Schema>): Schema[] {
    const found = allSpotsOf(schema)
        .map((spot) => spot.schema)
        .filter((each) => !read.has(each));

    found.forEach((each) => read.add(each));

    return found;
}

/** Each schema with a reference, and the pointer that says the same from the top. */
function pointedRefs(root: Schema): [Schema, string][] {
    const resources = resourcesOf(root);
    const found: [Schema, string][] = [];
    const read = new Set<Schema>();
    const pending = unreadUnder(root, read);

    // A list walked while it grows: what a reference reaches is read too, wherever it sits.
    for (const schema of pending) {
        const reached = reachedBy(resources, schema);

        if (reached !== undefined) {
            found.push([schema, reached.pointer]);
            pending.push(...unreadUnder(reached.target, read));
        }
    }

    return found;
}

/**
 * Writes every reference of a document as a pointer from its top, and leaves no address in it:
 * what only follows those pointers reads it as the checker reads the original. A document that
 * declares no address is left as it is.
 */
export function pointReferences(schema: unknown): void {
    if (!isRecord(schema) || resourcesOf(schema).addresses.length === 0) {
        return;
    }

    for (const [from, pointer] of pointedRefs(schema)) {
        from['$ref'] = pointer;
    }

    for (const spot of allSpotsOf(schema)) {
        delete spot.schema['$id'];
    }
}
