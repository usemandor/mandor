import { isRecord } from '@mandor/interop-core';

import { mapSubschemas, type Schema } from '../document/schema-walk.js';
import { canonical, COMPONENTS } from './schema-components.js';

/**
 * What each schema says, told by a number: two that say the same take the same one, whatever the
 * order of their keys, and a reference to a component reads as what that component says. Each
 * schema is read once, so a document whose models point at each other stays cheap.
 */
export function signatures(components: Readonly<Schema>): (node: unknown) => number {
    const ids = new Map<string, number>();
    const read = new WeakMap<object, number>();
    const named = new Map<string, number>();

    function idOf(text: string): number {
        const id = ids.get(text) ?? ids.size;

        ids.set(text, id);

        return id;
    }

    function ofComponent(name: string): number {
        const known = named.get(name);

        if (known !== undefined) {
            return known;
        }

        // What a model that leads back to itself reads while it is being told.
        named.set(name, idOf(`#${name}`));

        const id = of(components[name]);

        named.set(name, id);

        return id;
    }

    function ofSchema(node: Schema): number {
        const name = componentOf(node['$ref'], components);

        if (name !== undefined && Object.keys(node).length === 1) {
            return ofComponent(name);
        }

        const parts = mapSubschemas(node, of);
        const said = name === undefined ? parts : { ...parts, $ref: ofComponent(name) };

        return idOf(canonical(said));
    }

    function of(node: unknown): number {
        if (!isRecord(node)) {
            return idOf(canonical(node));
        }

        const id = read.get(node) ?? ofSchema(node);

        read.set(node, id);

        return id;
    }

    return of;
}

/** The component a reference names whole, when it names one of these. */
function componentOf(reference: unknown, components: Readonly<Schema>): string | undefined {
    if (typeof reference !== 'string' || !reference.startsWith(COMPONENTS)) {
        return undefined;
    }

    const name = reference.slice(COMPONENTS.length);

    return Object.hasOwn(components, name) ? name : undefined;
}
