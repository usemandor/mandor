import { isWithin } from './tree-paths.js';

/** What each change of structure of a tree says, in the words the disk will take it. */
export type Changes<N> = {
    add: { parent: string; node: N };
    rename: { path: string; name: string };
    remove: { path: string };
    /** A new order is placing a node where it already is: `from` and `to` are the same. */
    place: { from: string; to: string; parent: string; before: string | null };
};

export type ChangeKind = keyof Changes<unknown>;

export type TreeChange<N, K extends ChangeKind = ChangeKind> = {
    [P in K]: { kind: P } & Changes<N>[P];
}[K];

type Node = { path: string };

/** What one kind of change means for the paths of the tree. */
type Reading<C> = {
    /** What has to be read again off the disk once it is written. */
    changed: (change: C) => string[];
    /** What it stands on: with one of these gone there is nothing to write. */
    needs: (change: C) => string[];
    /** The path that exists only once main did it. */
    makes: (change: C) => string | null;
    /** The path that stops existing once main did it. */
    leaves: (change: C) => string | null;
    /** The path whose own file main writes over to do it. */
    rewrites: (change: C) => string | null;
};

const READINGS: { [K in ChangeKind]: Reading<Changes<Node>[K]> } = {
    add: {
        changed: ({ node }) => [node.path],
        needs: ({ node, parent }) => [parent, node.path],
        makes: ({ node }) => node.path,
        leaves: () => null,
        rewrites: () => null,
    },
    rename: {
        changed: ({ path }) => [path],
        needs: ({ path }) => [path],
        makes: () => null,
        leaves: () => null,
        rewrites: ({ path }) => path,
    },
    remove: {
        changed: ({ path }) => [path],
        needs: ({ path }) => [path],
        makes: () => null,
        leaves: ({ path }) => path,
        rewrites: () => null,
    },
    place: {
        changed: ({ from, to }) => [from, to],
        needs: ({ from, parent }) => [from, parent],
        makes: ({ from, to }) => (from === to ? null : to),
        leaves: ({ from, to }) => (from === to ? null : from),
        rewrites: () => null,
    },
};

function readingOf<N extends Node, K extends ChangeKind>({
    kind,
}: TreeChange<N, K>): Reading<Changes<Node>[K]> {
    return READINGS[kind];
}

export function changedPaths<N extends Node, K extends ChangeKind>(
    change: TreeChange<N, K>,
): string[] {
    return readingOf(change).changed(change);
}

export function madePath<N extends Node, K extends ChangeKind>(
    change: TreeChange<N, K>,
): string | null {
    return readingOf(change).makes(change);
}

export function leftPath<N extends Node, K extends ChangeKind>(
    change: TreeChange<N, K>,
): string | null {
    return readingOf(change).leaves(change);
}

export function rewrittenPath<N extends Node, K extends ChangeKind>(
    change: TreeChange<N, K>,
): string | null {
    return readingOf(change).rewrites(change);
}

/** Whether `later` is about a node that only `earlier` was going to put there. */
export function buildsOn<N extends Node, K extends ChangeKind, E extends ChangeKind>(
    later: TreeChange<N, K>,
    earlier: TreeChange<N, E>,
): boolean {
    const made = madePath(earlier);

    return (
        made !== null &&
        readingOf(later)
            .needs(later)
            .some((path) => isWithin(path, made))
    );
}
