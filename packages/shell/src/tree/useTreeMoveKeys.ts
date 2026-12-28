import { useEffect, useEffectEvent, type RefObject } from 'react';
import { tinykeys } from 'tinykeys';

import { focusedPathOf } from './focused-path.js';
import { spotOfKey, type KeyStep } from './spot-of-key.js';
import { treeNodeAt, type PathNode } from './tree-paths.js';
import type { SpotRule, TreeSpot } from './tree-spot.js';

/** The arrows with `Alt` held, so the bare ones keep walking the tree instead of moving it. */
const STEPS: Record<string, KeyStep> = {
    'Alt+ArrowDown': 'down',
    'Alt+ArrowLeft': 'out',
    'Alt+ArrowRight': 'in',
    'Alt+ArrowUp': 'up',
};

/** What the tree says of itself to move a node of it. */
export type TreeMoves<N> = {
    /** The tree as it is now, asked at each keypress. */
    nodes: () => readonly N[];
    allows?: SpotRule<N> | undefined;
    place: (node: N, spot: TreeSpot) => void;
};

/**
 * Moving a node without a pointer. The keys are heard on the tree and nowhere else, so they
 * mean nothing outside it, and what they move is whichever row has the focus. A keypress and a
 * drag are the same journey and end in the same call, which is why neither has its own writer.
 */
export function useTreeMoveKeys<N extends PathNode<N>>(
    tree: RefObject<HTMLElement | null>,
    moves: TreeMoves<N>,
): void {
    const takeStep = useEffectEvent((event: KeyboardEvent, step: KeyStep) => {
        const path = focusedPathOf(event.target);
        const nodes = moves.nodes();
        const node = path === null ? null : treeNodeAt(nodes, path);

        if (node === null) {
            return;
        }

        const spot = spotOfKey({ nodes, path: node.path, step, allows: moves.allows });

        if (spot === null) {
            return;
        }

        event.preventDefault();
        moves.place(node, spot);
    });

    useEffect(() => {
        const element = tree.current;

        if (element === null) {
            return undefined;
        }

        return tinykeys(
            element,
            Object.fromEntries(
                Object.entries(STEPS).map(([combination, step]) => [
                    combination,
                    (event: KeyboardEvent) => {
                        takeStep(event, step);
                    },
                ]),
            ),
        );
    }, [tree]);
}
