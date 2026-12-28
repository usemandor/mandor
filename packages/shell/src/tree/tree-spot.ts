import { cutPath, isWithin, type PathNode } from './tree-paths.js';

/** Where a node ends up: the folder that will hold it, and the sibling it lands above. */
export type TreeSpot = {
    /** The folder that receives it. Empty is the top level. */
    parent: string;
    /** The key of the sibling it goes above, or `null` to send it to the end of that level. */
    before: string | null;
};

/** Whether a tree takes that node at that spot. A tree that says nothing takes it anywhere. */
export type SpotRule<N> = (node: N, spot: TreeSpot) => boolean;

/** The key that follows one of the siblings, or `null` when it is the last of them. */
export function keyAfter<N extends PathNode<N>>(
    siblings: readonly N[],
    path: string,
): string | null {
    const at = siblings.findIndex((sibling) => sibling.path === path);
    const next = at < 0 ? undefined : siblings[at + 1];

    return next === undefined ? null : cutPath(next.path).key;
}

/** A folder cannot land inside itself, and neither can it land inside what it already holds. */
export function spotHolds(spot: TreeSpot, path: string): boolean {
    return spot.parent !== '' && isWithin(spot.parent, path);
}
