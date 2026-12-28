import type { ErrorCode } from '@mandor/ipc';

import type { PendingOf } from '../tree/drawn-changes.js';
import { buildsOn, type TreeChange } from '../tree/tree-change.js';
import { createAheadQueue } from '../writes/ahead-queue.js';
import { writeAhead, type AheadList, type AheadStep } from '../writes/write-ahead.js';
import type { FiledStore } from './filed-tree-shape.js';

type Pending<N> = PendingOf<TreeChange<N>>;

/** The changes of one tree on their way to disk, one gesture after another. */
export function filedWriter<N extends { path: string }>(
    store: FiledStore<N>,
    read: (workspaceId: string) => Promise<unknown>,
): (workspaceId: string, steps: readonly AheadStep<TreeChange<N>>[]) => Promise<boolean> {
    const queue = createAheadQueue();

    /** The last name the person typed among what was taken back is the one the notice keeps. */
    function refused(code: ErrorCode, taken: readonly Pending<N>[]): void {
        const typed = taken.flatMap(({ change }) => ('name' in change ? [change.name] : []));

        store.getState().setError(code, typed.at(-1));
    }

    function list(workspaceId: string): AheadList<Pending<N>> {
        return {
            queue,
            painted: () => store.getState().pending,
            paint: (changes) => {
                const { pending, setPending } = store.getState();

                setPending([...pending, ...changes]);
            },
            drop: (changes) => {
                const { pending, setPending } = store.getState();

                setPending(pending.filter((each) => !changes.includes(each)));
            },
            buildsOn: (later, earlier) => buildsOn(later.change, earlier.change),
            refused,
            read: () => read(workspaceId),
        };
    }

    return (workspaceId, steps) =>
        writeAhead(
            list(workspaceId),
            steps.map((step) => ({ ...step, change: { workspaceId, change: step.change } })),
        );
}
