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

    return resolvedSchema(text, new Map(Object.entries(held)));
}
