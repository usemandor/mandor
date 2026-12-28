import type { ErrorCode } from '@mandor/ipc';
import {
    buildsOn,
    createAheadQueue,
    writeAhead,
    type AheadList,
    type AheadStep,
    type PendingOf,
} from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import type { DocChange } from '../docs.slice.js';
import { loadDocs } from './load-docs.js';

const QUEUE = createAheadQueue();

/** One write of a gesture on the tree of docs: what it paints and how it reaches the disk. */
export type DocStep = AheadStep<DocChange>;

/** The last name the person typed among what was taken back is the one the notice keeps. */
function refused(code: ErrorCode, taken: readonly PendingOf<DocChange>[]): void {
    const typed = taken.flatMap(({ change }) => ('name' in change ? [change.name] : []));

    docsStore.getState().setError(code, typed.at(-1));
}

/** The docs of one workspace, as what is changed in them is painted and written. */
function docList(workspaceId: string): AheadList<PendingOf<DocChange>> {
    return {
        queue: QUEUE,
        painted: () => docsStore.getState().pending,
        paint: (changes) => {
            const { pending, setPending } = docsStore.getState();

            setPending([...pending, ...changes]);
        },
        drop: (changes) => {
            const { pending, setPending } = docsStore.getState();

            setPending(pending.filter((each) => !changes.includes(each)));
        },
        buildsOn: (later, earlier) => buildsOn(later.change, earlier.change),
        refused,
        read: () => loadDocs(workspaceId),
    };
}

/** A change of the tree of docs: on screen in the same gesture, written behind it. */
export function writeDocsAhead(workspaceId: string, steps: readonly DocStep[]): Promise<boolean> {
    return writeAhead(
        docList(workspaceId),
        steps.map((step) => ({ ...step, change: { workspaceId, change: step.change } })),
    );
}
