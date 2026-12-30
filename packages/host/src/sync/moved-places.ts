import { posix } from 'node:path';

import type { MergeTrees, TreeBlobs } from '@mandor/git';
import { MODEL_SUFFIX, RESPONSE_SUFFIX } from '@mandor/schema';

import { isFolderFile } from '../conflict/folder-files.js';

/**
 * A node of the collections, the docs or the models that one side took from one path to another.
 */
type Move = { from: string; to: string };

/** A tree of a workspace whose nodes move: how deep its files start, and what one of them is. */
type Tree = { depth: number; extensions: readonly string[]; item: string; folder: string };

/** By the directory of the tree. What lies above `depth` is the tree's own. */
const TREES: ReadonlyMap<string, Tree> = new Map([
    ['collections', { depth: 5, extensions: ['.yaml'], item: 'item', folder: 'folder' }],
    ['docs', { depth: 4, extensions: ['.md'], item: 'doc', folder: 'docfolder' }],
    [
        'models',
        {
            depth: 4,
            extensions: [MODEL_SUFFIX, RESPONSE_SUFFIX],
            item: 'model',
            folder: 'modelfolder',
        },
    ],
]);

/** A file of a folder is one level below the folder, which is at the least one below its tree. */
const FOLDER_FILE_DEPTH = 5;

/**
 * What a file of a tree is, wherever it lies: an item, a doc or a model is its file name and a
 * folder is the name of its directory, whichever of its two shapes the file has. Anything else is
 * nobody that moves.
 */
function identityOf(path: string): string | null {
    const parts = path.split('/');
    const [top, workspaceId = '', directory = ''] = parts;
    const name = parts.at(-1) ?? '';
    const tree = TREES.get(directory);

    if (top !== 'workspaces' || tree === undefined || parts.length < tree.depth) {
        return null;
    }

    if (isFolderFile(path)) {
        return folderIdentity(parts, `${workspaceId}/${tree.folder}`);
    }

    const told = tree.extensions.some((extension) => name.endsWith(extension));

    return told ? `${workspaceId}/${tree.item}/${name}` : null;
}

/** A folder is told by the name of its directory; the file of a tree's own top is no folder. */
function folderIdentity(parts: readonly string[], under: string): string | null {
    return parts.length < FOLDER_FILE_DEPTH ? null : `${under}/${parts.at(-2) ?? ''}`;
}

/** The files `side` has and `base` had not, by what they are. */
function arrivalsOf(base: TreeBlobs, side: TreeBlobs): Map<string, string[]> {
    const arrivals = new Map<string, string[]>();

    for (const path of side.keys()) {
        const identity = base.has(path) ? null : identityOf(path);

        if (identity !== null) {
            arrivals.set(identity, [...(arrivals.get(identity) ?? []), path]);
        }
    }

    return arrivals;
}

/** What `side` moved: gone from where it was, and in exactly one new place under the same name. */
function movesOf(base: TreeBlobs, side: TreeBlobs): Map<string, Move> {
    const arrivals = arrivalsOf(base, side);
    const moves = new Map<string, Move>();

    for (const from of base.keys()) {
        const identity = side.has(from) ? null : identityOf(from);
        const [to, ...others] = arrivals.get(identity ?? '') ?? [];

        if (identity !== null && to !== undefined && others.length === 0) {
            moves.set(identity, { from, to });
        }
    }

    return moves;
}

function isInside(path: string, folderFile: string): boolean {
    return path.startsWith(`${posix.dirname(folderFile)}/`);
}

/** Two folders each moved into the other cannot both be done: the other side's gives way. */
function crosses(move: Move, mine: Iterable<Move>): boolean {
    return [...mine].some(
        (own) =>
            isFolderFile(own.from) && isInside(move.to, own.from) && isInside(own.to, move.from),
    );
}

/** Where every path a move names ends up: where this side put it, else where the other one did. */
function destinationsOf(mine: Map<string, Move>, theirs: Map<string, Move>): Map<string, string> {
    const destinations = new Map<string, string>();

    for (const move of theirs.values()) {
        const to = crosses(move, mine.values()) ? move.from : move.to;

        destinations.set(move.from, to).set(move.to, to);
    }

    for (const [identity, move] of mine) {
        const other = theirs.get(identity);

        destinations.set(move.from, move.to).set(move.to, move.to);

        if (other !== undefined) {
            destinations.set(other.to, move.to);
        }
    }

    return destinations;
}

/** The directories a folder left, each with the one it is in now. */
function leftDirectories(destinations: ReadonlyMap<string, string>): Map<string, string> {
    const left = new Map<string, string>();

    for (const [from, to] of destinations) {
        if (isFolderFile(from) && posix.dirname(from) !== posix.dirname(to)) {
            left.set(posix.dirname(from), posix.dirname(to));
        }
    }

    return left;
}

/** A path under a folder that moved goes with it, the innermost folder first. */
function carried(path: string, left: ReadonlyMap<string, string>): string {
    const pending = new Map(left);
    let current = path;

    for (;;) {
        const above = [...pending.keys()].filter((dir) => current.startsWith(`${dir}/`));
        const [innermost] = above.sort((one, other) => other.length - one.length);

        if (innermost === undefined) {
            return current;
        }

        current = `${pending.get(innermost) ?? innermost}${current.slice(innermost.length)}`;
        // Each move is taken once, so no chain of them can go round.
        pending.delete(innermost);
    }
}

/**
 * Where each path of the three sides of a merge lands. A move is told by the name of what moved,
 * never by how alike two texts are, and what one side added under a folder the other moved goes
 * with the folder. Where both sides moved the same thing, this side's place wins.
 */
export function movedPlaces({ base, ours, theirs }: MergeTrees): (path: string) => string {
    const destinations = destinationsOf(movesOf(base, ours), movesOf(base, theirs));
    const left = leftDirectories(destinations);

    return (path) => carried(destinations.get(path) ?? path, left);
}
