import {
    appendToTreeLevel,
    orderTreeLevel,
    saveTreeOrder,
    takeFromTreeLevel,
} from '../tree/tree-order.js';
import { docsSpace } from './docs-space.js';

/** A level of the docs of one workspace. */
export type DocLevelPlace = { root: string; workspaceId: string; folder: string };

/** An order nobody can read costs the position and never the operation: its file is left as is. */
export function saveDocOrder(place: DocLevelPlace, order: string[]): Promise<void> {
    return saveTreeOrder(docsSpace(place.root, place.workspaceId), place.folder, order);
}

/** Puts what was just made at the end of its level. */
export function appendToLevel(place: DocLevelPlace, key: string): Promise<void> {
    return appendToTreeLevel(docsSpace(place.root, place.workspaceId), place.folder, [key]);
}

/** Takes what left a level out of its order. */
export function takeFromLevel(place: DocLevelPlace, key: string): Promise<void> {
    return takeFromTreeLevel(docsSpace(place.root, place.workspaceId), place.folder, key);
}

/** The order of a whole level as asked: what the list leaves out follows as it was. */
export function orderDocLevel(
    root: string,
    workspaceId: string,
    folder: string,
    keys: readonly string[],
): Promise<void> {
    return orderTreeLevel(docsSpace(root, workspaceId), folder, keys);
}
