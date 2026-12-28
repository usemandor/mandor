import { movesAmongPins, type PinnedMove } from './moves-among-pins.js';
import { pinnedFirst } from './pinned-first.js';
import type { PathNode } from './tree-paths.js';
import type { TreeSpot } from './tree-spot.js';

/** One tree of the lateral as its pins draw it, and what a move on that drawing writes. */
export type PinnedOrder<N> = {
    drawn: (nodes: readonly N[], pinned: readonly string[]) => readonly N[];
    moves: (nodes: readonly N[], pinned: readonly string[], move: PinnedMove<N>) => PinnedMove<N>[];
};

type Drawing<N> = { nodes: readonly N[]; pinned: readonly string[]; drawn: readonly N[] };

/** `keyOf` names what a node is pinned by, or nothing for one that cannot be pinned. */
export function createPinnedOrder<N extends PathNode<N>>(
    keyOf: (node: N) => string | null,
): PinnedOrder<N> {
    // One answer kept: every row of a tree asks about the same nodes and the same pins.
    let last: Drawing<N> | undefined;

    function isPinnedBy(pinned: readonly string[]): (node: N) => boolean {
        const keys = new Set(pinned);

        return (node) => {
            const key = keyOf(node);

            return key !== null && keys.has(key);
        };
    }

    function drawn(nodes: readonly N[], pinned: readonly string[]): readonly N[] {
        if (pinned.length === 0) {
            return nodes;
        }

        if (last?.nodes !== nodes || last.pinned !== pinned) {
            last = { nodes, pinned, drawn: pinnedFirst(nodes, isPinnedBy(pinned)) };
        }

        return last.drawn;
    }

    function moves(
        nodes: readonly N[],
        pinned: readonly string[],
        { dragged, spot }: { dragged: readonly N[]; spot: TreeSpot },
    ): PinnedMove<N>[] {
        return movesAmongPins({ nodes, dragged, spot, isPinned: isPinnedBy(pinned) });
    }

    return { drawn, moves };
}
