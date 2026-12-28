/** A change painted on screen that main has not confirmed, and the workspace it was made in. */
export type PendingOf<Change> = { workspaceId: string; change: Change };

/** The tree on screen: the one read off the disk with what still waits for main done on it. */
export function drawnChanges<Tree, Change>(
    read: Tree,
    workspaceId: string | null,
    pending: readonly PendingOf<Change>[],
    apply: (tree: Tree, change: Change) => Tree,
): Tree {
    return pending
        .filter((each) => each.workspaceId === workspaceId)
        .reduce((tree, { change }) => apply(tree, change), read);
}
