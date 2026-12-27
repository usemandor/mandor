import { isRecord } from '@mandor/interop-core';

import {
    DEFINITION_KEYS,
    mapSubschemas,
    pointerOf,
    referencesOf,
    type Schema,
    stepText,
} from '../document/schema-walk.js';

/** A schema that goes to components: the name it wants and where it hangs in its own schema. */
export type Definition = { at: readonly string[]; name: string; node: unknown };

/**
 * The definitions of one schema by where each hangs, the schema itself among them when a
 * reference of its own points into it, and an empty one for each name nobody wrote.
 */
export function definitionsOf(schema: Schema): Map<string, Definition> {
    const definitions = new Map<string, Definition>();

    collect(schema, [], definitions);

    for (const reference of referencesOf(schema)) {
        const target = pointerOf(reference);

        if (target !== undefined && ownerOf(definitions, target) === undefined) {
            const definition = unwritten(schema, target);

            definitions.set(keyOf(definition.at), definition);
        }
    }

    return definitions;
}

/** The definition a pointer leads into: the closest one above its target. */
export function ownerOf(
    definitions: ReadonlyMap<string, Definition>,
    target: readonly string[],
): Definition | undefined {
    for (let length = target.length; length >= 0; length -= 1) {
        const owner = definitions.get(keyOf(target.slice(0, length)));

        if (owner !== undefined) {
            return owner;
        }
    }

    return undefined;
}

/** A pointer as the references of the schema write it. */
export function keyOf(at: readonly string[]): string {
    return at.map(stepText).join('/');
}

function collect(node: unknown, at: readonly string[], into: Map<string, Definition>): void {
    if (!isRecord(node)) {
        return;
    }

    mapSubschemas(node, (child, steps) => {
        const here = [...at, ...steps];
        const [keyword = '', name = ''] = steps;

        if (DEFINITION_KEYS.includes(keyword)) {
            into.set(keyOf(here), { at: here, name, node: child });
        }

        collect(child, here, into);

        return child;
    });
}

/** The places a reference names one schema by: the definitions of its own, or the components. */
const NAMED_PLACES = [['$defs'], ['definitions'], ['components', 'schemas']];

/** What a reference asks for and no definition holds: a name never written, or the schema itself. */
function unwritten(schema: Schema, target: readonly string[]): Definition {
    const place = NAMED_PLACES.find((steps) => steps.every((step, at) => target[at] === step));

    if (place !== undefined) {
        const at = target.slice(0, place.length + 1);

        return { at, name: at[place.length] ?? '', node: {} };
    }

    const title = schema['title'];

    return { at: [], name: typeof title === 'string' ? title : 'Schema', node: schema };
}
