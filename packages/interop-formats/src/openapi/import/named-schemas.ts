import { isRecord } from '@mandor/interop-core';

import { asRecord, recordAt } from '../document/node-access.js';
import {
    pointerOf,
    referencesOf,
    type Schema,
    stepText,
    withReferences,
} from '../document/schema-walk.js';

/**
 * The schema of a request or a response that names schemas of `components`, as the text its
 * example keeps: each name goes with it as a definition of its own, so the export finds it again
 * under that name. None when it names none, or says something a definition cannot hold: it is
 * read with its references followed, as any other.
 */
export function namedSchemaText(
    holder: unknown,
    contentType: string,
    declared: Record<string, unknown>,
): string | undefined {
    const media = recordAt(recordAt(followed(asRecord(holder), declared), 'content'), contentType);
    const schema = media['schema'];

    if (!isRecord(schema)) {
        return undefined;
    }

    const names = namedBy(schema, recordAt(recordAt(declared, 'components'), 'schemas'));

    if (names === undefined || names.size === 0) {
        return undefined;
    }

    const bundled = {
        ...withReferences(schema, asDefinition),
        $defs: Object.fromEntries(
            [...names].map(([name, node]) => [name, withReferences(node, asDefinition)]),
        ),
    };

    return JSON.stringify(bundled, null, 2);
}

/** A node of the document with the references that stand for it followed. */
export function followed(
    node: Record<string, unknown>,
    declared: Record<string, unknown>,
    seen = new Set<unknown>(),
): Record<string, unknown> {
    const reference = node['$ref'];
    const steps = typeof reference === 'string' ? pointerOf(reference) : undefined;

    if (steps === undefined || seen.has(reference)) {
        return node;
    }

    const target = steps.reduce<unknown>((at, step) => asRecord(at)[step], declared);

    return followed(asRecord(target), declared, seen.add(reference));
}

/** The component a reference names, and the steps it takes into it; none for any other. */
function componentOf(reference: string): { name: string; rest: string[] } | undefined {
    const [components, schemas, name, ...rest] = pointerOf(reference) ?? [];

    return components === 'components' && schemas === 'schemas' && name !== undefined
        ? { name, rest }
        : undefined;
}

function asDefinition(reference: string): string {
    const component = componentOf(reference);

    return component === undefined
        ? reference
        : ['#', '$defs', component.name, ...component.rest].map(stepText).join('/');
}

/** A schema a definition can hold: no definitions of its own, no reference to anywhere else. */
function holdsAsDefinition(schema: unknown): schema is Schema {
    return (
        isRecord(schema) &&
        schema['$defs'] === undefined &&
        referencesOf(schema).every(
            (reference) => !reference.startsWith('#') || componentOf(reference) !== undefined,
        )
    );
}

/** The components a schema names that nobody has reached yet, each once. */
function newNames(schema: Schema, found: ReadonlyMap<string, Schema>): string[] {
    const names = referencesOf(schema).flatMap((reference) => componentOf(reference)?.name ?? []);

    return [...new Set(names)].filter((name) => !found.has(name));
}

/** Every component a schema reaches, by name; none when one of them cannot go with it. */
function namedBy(
    schema: Schema,
    components: Record<string, unknown>,
): Map<string, Schema> | undefined {
    const found = new Map<string, Schema>();
    const pending: unknown[] = [schema];

    for (const node of pending) {
        if (!holdsAsDefinition(node)) {
            return undefined;
        }

        for (const name of newNames(node, found)) {
            pending.push(components[name]);
            found.set(name, asRecord(components[name]));
        }
    }

    return found;
}
