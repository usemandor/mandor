const committedListeners = new Set<(root: string) => void>();
const failedListeners = new Set<(root: string, error: unknown) => void>();
const heldListeners = new Set<HeldListener>();
const movedListeners = new Set<(root: string) => void>();

/** Told of a file looked at before a commit: whether it stays out of it for the value it holds. */
type HeldListener = (root: string, path: string, held: boolean) => void;

/** Hears which files stay out of the history, and which no longer do. */
export function onHeldBack(listener: HeldListener): () => void {
    heldListeners.add(listener);

    return () => {
        heldListeners.delete(listener);
    };
}

export function announceHeldBack(root: string, path: string, held: boolean): void {
    for (const listener of heldListeners) {
        listener(root, path, held);
    }
}

/** Hears every commit that landed, with the repo it landed in. Answers how to stop hearing. */
export function onCommitted(listener: (root: string) => void): () => void {
    committedListeners.add(listener);

    return () => {
        committedListeners.delete(listener);
    };
}

/** Hears every commit git refused. The paths stay waiting: this is for the log, not for retry. */
export function onCommitFailed(listener: (root: string, error: unknown) => void): () => void {
    failedListeners.add(listener);

    return () => {
        failedListeners.delete(listener);
    };
}

/** Hears the history of a repo move: a commit here, or what a synchronization brought or sent. */
export function onHistoryMoved(listener: (root: string) => void): () => void {
    movedListeners.add(listener);

    return () => {
        movedListeners.delete(listener);
    };
}

export function announceHistoryMoved(root: string): void {
    for (const listener of movedListeners) {
        listener(root);
    }
}

/** Tells the listeners a commit landed, whoever made it: the scheduler or a change of shape. */
export function announceCommitted(root: string): void {
    for (const listener of committedListeners) {
        listener(root);
    }

    announceHistoryMoved(root);
}

export function announceCommitFailed(root: string, error: unknown): void {
    for (const listener of failedListeners) {
        listener(root, error);
    }
}
