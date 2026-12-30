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

/** The models each model calls, each model walked once however many schemas reach it. */
function callsOf(models: ModelNodes): (name: string) => readonly string[] {
    const calls = new Map<string, readonly string[]>();

    return (name) => {
        const known = calls.get(name) ?? calledBy(models.get(name), models);

        calls.set(name, known);

        return known;
    };
}

/** Every model that is called, straight or through others. */
function reachedFrom(
    called: readonly string[],
    callsBy: (name: string) => readonly string[],
): string[] {
    const reached = new Set(called);

    // A set walked while it grows: what a model calls is followed after it.
    for (const name of reached) {
        for (const each of callsBy(name)) {
            reached.add(each);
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
    const callsBy = callsOf(models);
    const definitionOf = (name: string) => {
        const node = models.get(name);

        return isRecord(node) ? withModelsAt(node, models, addressOf) : node;
    };

    return (schema) => {
        const reached = reachedFrom(calledBy(schema, models), callsBy);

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
