import { type ModelUse, modelUses } from '@mandor/store-fs';

import { markedName } from '../address/marked-name.js';
import { nodeIdOf } from './node-place.js';

/** How many uses an answer shows unless every one is asked: a model may have thousands. */
const SHOWN = 20;

/** A use as an agent reads it: the request, message or model by what finds it, and where. */
export type ToldUse = { id?: string; model?: string; name?: string; at: string[] };

/** Only a model among what calls one is filed by a name; the rest by a path or an id. */
function toldUse(workspaceId: string, { entity, name: written, mark, at }: ModelUse): ToldUse {
    const name = markedName(written, mark);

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

/**
 * The uses of an answer under `key`: the first ones and, beside them, how many there are; every
 * one when `all` is asked. Nothing is said of a model nothing calls.
 */
export function listedUses(
    key: 'usedBy' | 'review' | 'brokenExamples',
    uses: readonly unknown[],
    all = false,
): object {
    if (uses.length === 0) {
        return {};
    }

    return { [`${key}Count`]: uses.length, [key]: all ? uses : uses.slice(0, SHOWN) };
}
