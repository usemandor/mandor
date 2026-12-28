import { pinnedFirst } from './pinned-first.js';
import { cutPath, siblingsIn, type PathNode } from './tree-paths.js';
import { keyAfter, type TreeSpot } from './tree-spot.js';

/** A move asked on a tree drawn with its pins on top. */
export type PinnedDrop<N> = {
    /** The tree in the order the disk has, not the one drawn. */
    nodes: readonly N[];
    dragged: readonly N[];
    spot: TreeSpot;
    isPinned: (node: N) => boolean;
};

/** Some of the nodes carried, and the spot of the disk where they go. */
export type PinnedMove<N> = { dragged: readonly N[]; spot: TreeSpot };

/** The level a group lands in: as the disk has it and as it is drawn, without what is carried. */
type Level<N> = { disk: readonly N[]; drawn: readonly N[]; pinned: number };

/**
 * Turns a spot of the drawn tree into the moves the disk takes. The order by hand is everyone's
 * and the pins are one person's, so a node only moves among those of its own group: dropped in
 * the other one, it goes to the closest gap of its own, and nothing is written when that is where
 * it already was. A level with no pin in it moves as it always did.
 */
export function movesAmongPins<N extends PathNode<N>>(drop: PinnedDrop<N>): PinnedMove<N>[] {
    const { dragged, isPinned, nodes, spot } = drop;
    const carried = new Set(dragged.map((node) => node.path));
    const disk = siblingsIn(nodes, spot.parent).filter((node) => !carried.has(node.path));
    const pinned = disk.filter((node) => isPinned(node)).length;

    if (pinned === 0 && !dragged.some((node) => isPinned(node))) {
        return [{ dragged, spot }];
    }

    const level = { disk, drawn: pinnedFirst(disk, isPinned), pinned };
    const groups = [
        dragged.filter((node) => isPinned(node)),
        dragged.filter((node) => !isPinned(node)),
    ];

    return groups
        .filter((group) => group.length > 0)
        .flatMap((group) => groupMove(drop, level, group));
}

function groupMove<N extends PathNode<N>>(
    drop: PinnedDrop<N>,
    level: Level<N>,
    group: readonly N[],
): PinnedMove<N>[] {
    const isPinned = group.every((node) => drop.isPinned(node));
    const [first, last] = isPinned ? [0, level.pinned] : [level.pinned, level.drawn.length];
    const at = Math.min(Math.max(gapOf(level.drawn, drop.spot), first), last);

    if (staysPut(drop, group, level.drawn.toSpliced(at, 0, ...group))) {
        return [];
    }

    const before = at < last ? keyAt(level.drawn, at) : beforeAtEnd(drop.spot, level, isPinned);

    return [{ dragged: group, spot: { parent: drop.spot.parent, before } }];
}

/** How many of the level stand above the spot. */
function gapOf<N extends PathNode<N>>(drawn: readonly N[], { before }: TreeSpot): number {
    const at = drawn.findIndex((node) => cutPath(node.path).key === before);

    return at < 0 ? drawn.length : at;
}

function keyAt<N extends PathNode<N>>(drawn: readonly N[], at: number): string | null {
    const node = drawn[at];

    return node === undefined ? null : cutPath(node.path).key;
}

/**
 * Where the disk takes what lands at the end of its group. After the others is the end of the
 * level; after the pins is right after the last of them, and with no other pin it is where the
 * drop said.
 */
function beforeAtEnd<N extends PathNode<N>>(
    spot: TreeSpot,
    { disk, drawn, pinned }: Level<N>,
    isPinned: boolean,
): string | null {
    if (!isPinned) {
        return null;
    }

    const lastPinned = drawn[pinned - 1];

    return lastPinned === undefined ? spot.before : keyAfter(disk, lastPinned.path);
}

/** Whether the level would be drawn as it already is, with the group in the folder it is in. */
function staysPut<N extends PathNode<N>>(
    { dragged, isPinned, nodes, spot }: PinnedDrop<N>,
    group: readonly N[],
    landed: readonly N[],
): boolean {
    const mine = new Set(group.map((node) => node.path));
    const others = new Set(dragged.map((node) => node.path).filter((path) => !mine.has(path)));
    const now = pinnedFirst(siblingsIn(nodes, spot.parent), isPinned).filter(
        (node) => !others.has(node.path),
    );

    return now.length === landed.length && now.every((node, at) => node.path === landed[at]?.path);
}
