import { reconciledOrder } from '@mandor/schema';

import { orderPlacing, orderRenaming, orderWithout } from '../collection/ordered-names.js';
import { FileReadError } from '../disk/file-read-error.js';
import { levelNodes, treeKey } from './read-tree.js';
import { readTreeLevel, writeTreeLevel } from './tree-level.js';
import type { TreeSpace } from './tree-space.js';

/** The keys of a level in the order it reads now, saved or not. */
async function keysOf(space: TreeSpace, folder: string): Promise<string[]> {
    return (await levelNodes(space, folder)).map(treeKey);
}

/** An order nobody can read costs the position and never the operation: its file is left as is. */
export async function saveTreeOrder(
    space: TreeSpace,
    folder: string,
    order: string[],
): Promise<void> {
    try {
        await writeTreeLevel(space, folder, { order });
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
export async function placeInTreeLevel(
    space: TreeSpace,
    folder: string,
    key: string,
    before?: string | null,
): Promise<void> {
    const { order } = await readTreeLevel(space, folder);

    if (order.length === 0 && before === undefined) {
        return;
    }

    const keys = await keysOf(space, folder);

    await saveTreeOrder(space, folder, orderPlacing(keys, { name: key, before: before ?? null }));
}

/**
 * The same for many at once, at the end and in the order given: the level is read once, however
 * many arrived.
 */
export async function placeAllInTreeLevel(
    space: TreeSpace,
    folder: string,
    keys: readonly string[],
): Promise<void> {
    const { order } = await readTreeLevel(space, folder);

    if (order.length === 0) {
        return;
    }

    const arrived = new Set(keys);
    const there = (await keysOf(space, folder)).filter((key) => !arrived.has(key));

    await saveTreeOrder(space, folder, [...there, ...keys]);
}

/** Takes what left a level out of its order. */
export async function takeFromTreeLevel(
    space: TreeSpace,
    folder: string,
    key: string,
): Promise<void> {
    const { order } = await readTreeLevel(space, folder);

    if (order.includes(key)) {
        await saveTreeOrder(space, folder, orderWithout(order, key));
    }
}

/** Keeps the place of what is now filed under another name. */
export async function renameInTreeLevel(
    space: TreeSpace,
    folder: string,
    from: string,
    to: string,
): Promise<void> {
    const { order } = await readTreeLevel(space, folder);

    if (order.includes(from)) {
        await saveTreeOrder(space, folder, orderRenaming(order, from, to));
    }
}

/** The order of a whole level as asked: what the list leaves out follows as it was. */
export async function orderTreeLevel(
    space: TreeSpace,
    folder: string,
    keys: readonly string[],
): Promise<void> {
    const now = await keysOf(space, folder);
    // What is left out comes as `now` holds it: a comparison that moves nothing keeps it so.
    const order = reconciledOrder(keys, now, () => 0);

    await writeTreeLevel(space, folder, { order });
}
