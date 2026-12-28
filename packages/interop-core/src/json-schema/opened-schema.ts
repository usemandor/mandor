import { isRecord } from '../ir/is-record.js';

import { calledModel, type ModelNodes, withModelsAt } from './model-nodes.js';
import { referencesOf, type Schema, stepText } from './schema-walk.js';

/** The key a model goes by among the definitions of an opened schema: no definition is named so. */
function keyOf(name: string): string {
    return `model:${name}`;
}

/** Where a model sits inside an opened schema. */
function addressOf(name: string): string {
    return `#/$defs/${stepText(keyOf(name))}`;
}

/** The models one schema calls straight, by name. */
function calledBy(schema: unknown, models: ModelNodes): string[] {
    return referencesOf(schema).flatMap((reference) => calledModel(reference, models)?.name ?? []);
}

/** Every model a schema calls, straight or through others. */
function reachedBy(schema: Schema, models: ModelNodes): string[] {
    const reached = new Set<string>();
    const pending: unknown[] = [schema];

    // A list walked while it grows: what a model calls is followed after it.
    for (const node of pending) {
        const fresh = calledBy(node, models).filter((name) => !reached.has(name));

        for (const name of fresh) {
            reached.add(name);
            pending.push(models.get(name));
        }
    }

    return [...reached];
}

/** What the root of a schema is when all it says is a call to another one. */
function rootOf(schema: Schema, definitions: Schema): Schema {
    let root = schema;
    const seen = new Set<unknown>();

    while (typeof root['$ref'] === 'string' && !seen.has(root['$ref'])) {
        const { $ref, ...beside } = root;
        const key = $ref.replace('#/$defs/', '');
        const called = definitions[key];

        if (!isRecord(called)) {
            break;
        }

        seen.add($ref);
        root = { ...called, ...beside };
    }

    return root;
}

/**
 * A schema as a reader of types sees it: the models it calls are among its definitions, where its
 * pointers reach them, and one that is only a call is what it calls. It is read, never written.
 */
export function openedBy(models: ModelNodes): (schema: Schema) => Schema {
    const written = new Map<string, unknown>();
    const definitionOf = (name: string) => {
        const node = models.get(name);

        return isRecord(node) ? withModelsAt(node, models, addressOf) : node;
    };

    return (schema) => {
        const reached = reachedBy(schema, models);

        if (reached.length === 0) {
            return schema;
        }

        const definitions = Object.fromEntries(
            reached.map((name) => {
                const known = written.get(name) ?? definitionOf(name);

                written.set(name, known);

                return [keyOf(name), known];
            }),
        );
        const own = withModelsAt(schema, models, addressOf);
        const $defs = { ...(isRecord(own['$defs']) ? own['$defs'] : {}), ...definitions };

        return { ...rootOf(own, definitions), $defs };
    };
}
