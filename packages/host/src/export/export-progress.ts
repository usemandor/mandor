import type { ExportProgress } from '@mandor/ipc';

import type { DocumentState } from './export-documents.js';

/** The least time between two pushes: the window draws no faster than it is read. */
const PUSH_EVERY_MS = 100;

export type ProgressTold = {
    mark: (index: number, state: DocumentState) => void;
    /** Drops what was still to be told: after the answer of the write, nothing else is said. */
    close: () => void;
};

/**
 * Tells how far a write is: the whole list at once, all waiting, and then what changes, at most
 * every so often. What changed in between goes with the next push.
 */
export function tellProgress(
    names: readonly (string | null)[],
    push: (progress: ExportProgress) => void,
): ProgressTold {
    const documents: ExportProgress['documents'] = names.map((name) => ({
        name,
        state: 'waiting',
    }));
    let toldAt = 0;
    let pending: ReturnType<typeof setTimeout> | undefined;

    function send(): void {
        pending = undefined;
        toldAt = performance.now();
        push({ documents: documents.map((document) => ({ ...document })) });
    }

    function mark(index: number, state: DocumentState): void {
        const document = documents[index];
        const wait = toldAt + PUSH_EVERY_MS - performance.now();

        if (document !== undefined) {
            document.state = state;
        }

        if (pending !== undefined) {
            return;
        }

        // Told on the spot when it may be, so it shows before the work that follows starts.
        if (wait <= 0) {
            send();

            return;
        }

        pending = setTimeout(send, wait);
    }

    send();

    return {
        mark,
        close: () => {
            clearTimeout(pending);
        },
    };
}
