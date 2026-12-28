import { childPath, type DocNode } from '@mandor/schema';
import { bridge, cutPath, isWithin, type TreeSpot } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { writeDocsAhead, type DocStep } from './doc-list.js';

/** Where a line was, and where it is now. */
type Move = { from: string; to: string };

/**
 * Puts lines where a drag or a keypress left them, all at once on screen and one after another on
 * disk, in the same spot, so they land together and in the order they had. The first refusal stops
 * the rest, and what did not move goes back. A doc is told by its name, so no tab moves with it.
 */
export async function placeDocs(
    workspaceId: string,
    lines: readonly DocNode[],
    spot: TreeSpot,
): Promise<void> {
    const moves = lines.map(({ path }) => ({
        from: path,
        to: childPath(spot.parent, cutPath(path).key),
    }));
    const done: Move[] = [];

    follow(workspaceId, moves);

    if (!(await writeDocsAhead(workspaceId, moves.map(placing)))) {
        follow(
            workspaceId,
            moves
                .filter((move) => !done.includes(move))
                .map(({ from, to }) => ({
                    from: to,
                    to: from,
                })),
        );
    }

    function placing(move: Move): DocStep {
        const { from, to } = move;
        const { parent, before } = spot;

        return {
            change: { kind: 'place', from, to, parent, before },
            write: () => bridge.doc.move({ workspaceId, from, parent, before }),
            written: () => {
                done.push(move);
            },
        };
    }
}

/** What was taken or folded at or under a line that moves follows it. */
function follow(workspaceId: string, moves: readonly Move[]): void {
    const { selected, folded, setSelected, fold } = docsStore.getState();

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
