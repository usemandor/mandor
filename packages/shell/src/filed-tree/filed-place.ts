import { childPath } from '@mandor/schema';

import type { TreeChange } from '../tree/tree-change.js';
import { cutPath, isWithin, type PathNode } from '../tree/tree-paths.js';
import type { TreeSpot } from '../tree/tree-spot.js';
import type { AheadStep } from '../writes/write-ahead.js';
import type { FiledTree } from './filed-tree-shape.js';

/** Where a line was, and where it is now. */
type Move = { from: string; to: string };

/**
 * Puts lines where a drag or a keypress left them, all at once on screen and one after another on
 * disk, in the same spot, so they land together and in the order they had. The first refusal stops
 * the rest, and what did not move goes back.
 */
export async function placeFiled<N extends PathNode<N>>(
    tree: FiledTree<N>,
    workspaceId: string,
    lines: readonly N[],
    spot: TreeSpot,
): Promise<void> {
    const moves = lines.map(({ path }) => ({
        from: path,
        to: childPath(spot.parent, cutPath(path).key),
    }));
    const done: Move[] = [];

    follow(tree, workspaceId, moves);

    if (!(await tree.write(workspaceId, moves.map(placing)))) {
        const back = moves
            .filter((move) => !done.includes(move))
            .map(({ from, to }) => ({ from: to, to: from }));

        follow(tree, workspaceId, back);
    }

    function placing(move: Move): AheadStep<TreeChange<N>> {
        const { from, to } = move;
        const { parent, before } = spot;

        return {
            change: { kind: 'place', from, to, parent, before },
            write: () => tree.disk().move({ workspaceId, from, parent, before }),
            written: () => {
                done.push(move);
            },
        };
    }
}

/** What was taken or folded at or under a line that moves follows it. */
function follow<N>(tree: FiledTree<N>, workspaceId: string, moves: readonly Move[]): void {
    const { selected, folded, setSelected, fold } = tree.store.getState();

    function movedPath(path: string): string {
        const move = moves.find(({ from }) => isWithin(path, from));

        return move === undefined ? path : `${move.to}${path.slice(move.from.length)}`;
    }

    setSelected(selected.map(movedPath));

    for (const path of folded[workspaceId] ?? []) {
        if (movedPath(path) !== path) {
            fold(workspaceId, path, false);
            fold(workspaceId, movedPath(path), true);
        }
    }
}
