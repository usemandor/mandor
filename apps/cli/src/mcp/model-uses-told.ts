import { type ModelUse, modelUses } from '@mandor/store-fs';

import { nodeIdOf } from './node-place.js';

/** A use as an agent reads it: the request, message or model by what finds it, and where. */
export type ToldUse = { id?: string; model?: string; name?: string; at: string[] };

/** Only a model among what calls one is filed by a name; the rest by a path or an id. */
function toldUse(workspaceId: string, { entity, name, at }: ModelUse): ToldUse {
    if ('name' in entity) {
        return { model: entity.name, at };
    }

    if ('path' in entity) {
        return { id: nodeIdOf(workspaceId, entity.path), name, at };
    }

    return 'id' in entity ? { id: nodeIdOf(workspaceId, entity.id), name, at } : { name, at };
}

export function toldUses(workspaceId: string, uses: readonly ModelUse[]): ToldUse[] {
    return uses.map((use) => toldUse(workspaceId, use));
}

/** Where a model is called from, but by itself. */
export async function usedBy(root: string, workspaceId: string, name: string): Promise<ToldUse[]> {
    const uses = await modelUses(root, workspaceId, name);
    const others = uses.filter(({ entity }) => !('name' in entity && entity.name === name));

    return toldUses(workspaceId, others);
}
