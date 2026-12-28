import { cutPath, isWithin } from '../tree/tree-paths.js';

/**
 * The folders left open in one tree. Every folder stands closed until somebody opens it, so what
 * is written down is what was opened. Each operation answers the same list when it changes
 * nothing, which is how a gesture that opens nothing new neither redraws nor saves.
 */
export type OpenFolders = readonly string[];

/** Where a folder, or a line that holds one, was and where it is now. */
export type FolderMove = { from: string; to: string };

/** The paths of the folders that hide `path`, the outermost first. */
export function ancestorFolders(path: string): string[] {
    const { parent } = cutPath(path);

    return parent === '' ? [] : [...ancestorFolders(parent), parent];
}

export function withFolders(open: OpenFolders, paths: readonly string[]): OpenFolders {
    const taken = new Set(open);
    const added = paths.filter((path) => !taken.has(path));

    return added.length === 0 ? open : [...open, ...added];
}

/** The list without the paths `leaves` answers for. */
function without(open: OpenFolders, leaves: (path: string) => boolean): OpenFolders {
    const kept = open.filter((path) => !leaves(path));

    return kept.length === open.length ? open : kept;
}

export function withoutFolder(open: OpenFolders, folder: string): OpenFolders {
    return without(open, (path) => path === folder);
}

/** Without a folder and everything open inside it. */
export function withoutBranch(open: OpenFolders, folder: string): OpenFolders {
    return without(open, (path) => isWithin(path, folder));
}

/** Without what the tree no longer holds, given the path of every folder it does. */
export function standingFolders(open: OpenFolders, standing: readonly string[]): OpenFolders {
    const held = new Set(standing);

    return without(open, (path) => !held.has(path));
}

/** A folder that moves, and whatever is open inside it, stays open where it lands. */
export function movedFolders(open: OpenFolders, moves: readonly FolderMove[]): OpenFolders {
    const moved = open.map((path) => {
        const move = moves.find(({ from }) => isWithin(path, from));

        return move === undefined ? path : `${move.to}${path.slice(move.from.length)}`;
    });

    return moved.every((path, at) => path === open[at]) ? open : moved;
}

/**
 * Puts back what was open at or under a move that never happened. It adds rather than turns the
 * move round: the read that followed the refusal has already forgotten the paths it never saw.
 */
export function refusedFolders(
    open: OpenFolders,
    held: OpenFolders,
    done: readonly FolderMove[],
): OpenFolders {
    return withFolders(
        open,
        held.filter((path) => !done.some(({ from }) => isWithin(path, from))),
    );
}
