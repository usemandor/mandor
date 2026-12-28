import { reconciledOrder } from '@mandor/schema';

import { orderPlacing, orderWithout } from '../collection/ordered-names.js';
import { FileReadError } from '../disk/file-read-error.js';
import { readDocLevel, writeDocLevel } from './doc-level.js';
import { docKey, levelNodes } from './read-doc-tree.js';

/** A level of the docs of one workspace. */
export type DocLevelPlace = { root: string; workspaceId: string; folder: string };

/** The keys of a level in the order it reads now, saved or not. */
async function keysOf(place: DocLevelPlace): Promise<string[]> {
    return (await levelNodes(place)).map(docKey);
}

/** An order nobody can read costs the position and never the operation: its file is left as is. */
export async function saveDocOrder(place: DocLevelPlace, order: string[]): Promise<void> {
    try {
        await writeDocLevel(place.root, place.workspaceId, place.folder, { order });
    } catch (error) {
        if (!(error instanceof FileReadError)) {
            throw error;
        }
    }
}

/**
 * Puts what is already in the level at its place: above `before`, or at the end for `null`. With
 * no place asked for, a level nobody ordered stays by title and one somebody did takes it last.
 */
export async function placeInLevel(
    place: DocLevelPlace,
    key: string,
    before?: string | null,
): Promise<void> {
    const { order } = await readDocLevel(place.root, place.workspaceId, place.folder);

    if (order.length === 0 && before === undefined) {
        return;
    }

    const keys = await keysOf(place);

    await saveDocOrder(place, orderPlacing(keys, { name: key, before: before ?? null }));
}

/** Takes what left a level out of its order. */
export async function takeFromLevel(place: DocLevelPlace, key: string): Promise<void> {
    const { order } = await readDocLevel(place.root, place.workspaceId, place.folder);

    if (order.includes(key)) {
        await saveDocOrder(place, orderWithout(order, key));
    }
}

/** The order of a whole level as asked: what the list leaves out follows as it was. */
export async function orderDocLevel(
    root: string,
    workspaceId: string,
    folder: string,
    keys: readonly string[],
): Promise<void> {
    const now = await keysOf({ root, workspaceId, folder });
    // What is left out comes as `now` holds it: a comparison that moves nothing keeps it so.
    const order = reconciledOrder(keys, now, () => 0);

    await writeDocLevel(root, workspaceId, folder, { order });
}
