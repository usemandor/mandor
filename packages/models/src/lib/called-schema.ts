import { namedRefsIn, resolvedSchema, type ResolvedSchema } from '@mandor/validate';

import { modelsStore } from '../models-store.js';
import { loadModelSchemas } from './load-model-schemas.js';

/** The read of each workspace still on its way: a burst of askers shares it. */
const asking = new Map<string, Promise<void>>();

function askSchemas(workspaceId: string): Promise<void> {
    const pending = asking.get(workspaceId);

    if (pending !== undefined) {
        return pending;
    }

    const read = loadModelSchemas(workspaceId).finally(() => {
        asking.delete(workspaceId);
    });

    asking.set(workspaceId, read);

    return read;
}

/** The schemas the store holds of the workspace, or nothing while it holds none of it. */
function heldSchemas(workspaceId: string): Record<string, string> | null {
    const { schemas, schemasOf } = modelsStore.getState();

    return schemasOf === workspaceId ? schemas : null;
}

/** How many schemas stay resolved: a connection that receives has few channels with one. */
const KEPT = 32;

/** The schemas resolved against each set of models held, gone when the set is. */
const resolved = new WeakMap<Readonly<Record<string, string>>, Map<string, ResolvedSchema>>();

/** A schema with the models inside, resolved once however many frames are set against it. */
function resolvedBy(held: Readonly<Record<string, string>>, text: string): ResolvedSchema {
    const known = resolved.get(held) ?? new Map<string, ResolvedSchema>();
    const found = known.get(text);

    if (found !== undefined) {
        return found;
    }

    const made = resolvedSchema(text, new Map(Object.entries(held)));
    const oldest = known.keys().next();

    if (known.size === KEPT && !oldest.done) {
        known.delete(oldest.value);
    }

    known.set(text, made);
    resolved.set(held, known);

    return made;
}

/**
 * `useCalledSchema` for what judges outside a component: the schema with the models it calls by
 * name inside, read once if nothing holds them yet, and the ones it could not be judged by.
 * Nothing when the models could not be read: what is judged then is not to be kept.
 */
export async function calledSchema(
    workspaceId: string,
    text: string,
): Promise<ResolvedSchema | undefined> {
    if (namedRefsIn(text).length === 0) {
        return { text, unchecked: [] };
    }

    if (heldSchemas(workspaceId) === null) {
        await askSchemas(workspaceId);
    }

    const held = heldSchemas(workspaceId);

    if (held === null) {
        return undefined;
    }

    return resolvedBy(held, text);
}
