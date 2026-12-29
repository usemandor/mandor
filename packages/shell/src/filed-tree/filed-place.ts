import { childPath } from '@mandor/schema';

import { shellStore } from '../shell-store.js';
import {
    ancestorFolders,
    movedFolders,
    refusedFolders,
    withFolders,
    type FolderMove,
} from '../sidebar/open-folders.js';
import type { TreeChange } from '../tree/tree-change.js';
import { cutPath, isWithin, type PathNode } from '../tree/tree-paths.js';
import type { TreeSpot } from '../tree/tree-spot.js';
import type { AheadStep } from '../writes/write-ahead.js';
import type { FiledTree } from './filed-tree-shape.js';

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
    const done: FolderMove[] = [];
    const held = shellStore.getState().openFolders[workspaceId]?.[tree.area] ?? [];

    follow(tree, workspaceId, moves);

    if (!(await tree.write(workspaceId, moves.map(placing)))) {
        const back = moves
            .filter((move) => !done.includes(move))
            .map(({ from, to }) => ({ from: to, to: from }));

        followSelection(tree, back);
        shellStore
            .getState()
            .changeOpenFolders(workspaceId, tree.area, (open) => refusedFolders(open, held, done));
    }

    function placing(move: FolderMove): AheadStep<TreeChange<N>> {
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

/**
 * What was taken or open at or under a line that moves follows it, and the folders it lands in
 * open, so what was moved is on screen.
 */
function follow<N>(tree: FiledTree<N>, workspaceId: string, moves: readonly FolderMove[]): void {
    const landing = moves.flatMap(({ to }) => ancestorFolders(to));

    followSelection(tree, moves);
    shellStore
        .getState()
        .changeOpenFolders(workspaceId, tree.area, (open) =>
            withFolders(movedFolders(open, moves), landing),
        );
}

/** What was taken at or under a line that moves follows it. */
function followSelection<N>(tree: FiledTree<N>, moves: readonly FolderMove[]): void {
    const { selected, setSelected } = tree.store.getState();

    function movedPath(path: string): string {
        const move = moves.find(({ from }) => isWithin(path, from));

        return move === undefined ? path : `${move.to}${path.slice(move.from.length)}`;
    }

    setSelected(selected.map(movedPath));
}
