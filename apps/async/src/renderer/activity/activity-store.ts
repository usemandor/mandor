import { ACTIVITY_WINDOW_BYTES } from '@mandor/ipc';
import type { ResourceUri } from '@mandor/schema';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import type { ActivityEntry, NewActivityEntry } from './activity-entry.js';
import { activityKept } from './activity-kept.js';
import { initialActivitySlice, type ActivitySlice } from './activity.slice.js';
import type { TimelineNarrowing } from './lib/timeline-narrowing.js';

/**
 * Entries arrive from main in batches and the panel renders virtualized over this buffer. Two
 * caps hold it: one on how many entries it keeps, as many as the person chose, one on what they
 * weigh. A resource that talks without pause trips the first, one that says little but enormous
 * trips the second, and either way the oldest entries are dropped instead of the renderer growing
 * without bound. The most of both is in the contract: main reads it to send a heavy batch with
 * only the tail kept here.
 */

type ActivityActions = {
    /**
     * Takes in a batch for a resource. `dropped` is how many frames main left behind before the
     * batch crossed: they count with the ones the buffer itself lets go of.
     */
    appendActivity: (
        resource: ResourceUri,
        entries: readonly NewActivityEntry[],
        dropped?: number,
    ) => void;
    clearActivity: (resource: ResourceUri) => void;
    /** Drops from every resource what is past the count kept now, as a lower setting asks. */
    trimActivity: () => void;
    setNarrowing: (resource: ResourceUri, narrowing: TimelineNarrowing) => void;
    reset: () => void;
};

export type ActivityStore = ActivityActions & ActivitySlice;
export type ActivityStoreApi = StoreApi<ActivityStore>;

function without<T>(entries: Record<string, T>, key: string): Record<string, T> {
    return Object.fromEntries(Object.entries(entries).filter(([each]) => each !== key));
}

function weightOf(buffer: readonly ActivityEntry[]): number {
    return buffer.reduce((total, each) => total + each.bytes, 0);
}

/** What a buffer holds once trimmed, and how many entries the trimming let go of. */
type Trimmed = { dropped: number; kept: ActivityEntry[] };

/**
 * Drops from the front until both caps hold. The newest entry is never dropped: one frame
 * larger than the whole cap is still the frame that just arrived, and hiding it would be
 * losing the very thing the panel is for. It says how many it dropped, for the list to say.
 */
function trimmed(buffer: readonly ActivityEntry[]): Trimmed {
    const limit = activityKept.getState().entries;
    let held = weightOf(buffer);
    let start = 0;

    while (
        start < buffer.length - 1 &&
        (buffer.length - start > limit || held > ACTIVITY_WINDOW_BYTES)
    ) {
        held -= buffer[start]?.bytes ?? 0;
        start += 1;
    }

    return { dropped: start, kept: buffer.slice(start) };
}

/** The narrowings with the operation of a resource let go: what it named is leaving the list. */
function unheld(
    narrowings: ActivitySlice['narrowings'],
    resource: ResourceUri,
): ActivitySlice['narrowings'] {
    const narrowing = narrowings[resource];

    return narrowing === undefined
        ? narrowings
        : { ...narrowings, [resource]: { ...narrowing, operationId: null } };
}

/** The counts with one more resource's dropped entries added, the same object when none were. */
function counted(
    counts: Record<ResourceUri, number>,
    resource: ResourceUri,
    dropped: number,
): Record<ResourceUri, number> {
    return dropped === 0 ? counts : { ...counts, [resource]: (counts[resource] ?? 0) + dropped };
}

/** Every buffer past `limit` trimmed, with what that dropped added to the counts. */
function trimmedAll(
    state: ActivitySlice,
    limit: number,
): Pick<ActivitySlice, 'droppedCount' | 'entries'> {
    const pruned = Object.entries(state.entries).map(([resource, buffer]) => ({
        resource,
        ...(buffer.length > limit ? trimmed(buffer) : { dropped: 0, kept: buffer }),
    }));

    return {
        droppedCount: pruned.reduce(
            (counts, each) => counted(counts, each.resource, each.dropped),
            state.droppedCount,
        ),
        entries: Object.fromEntries(pruned.map((each) => [each.resource, each.kept])),
    };
}

function actionsFor(set: ActivityStoreApi['setState']): ActivityActions {
    let sequence = 0;

    function named(batch: readonly NewActivityEntry[]): ActivityEntry[] {
        return batch.map((each) => {
            sequence += 1;

            return { ...each, id: String(sequence) };
        });
    }

    return {
        appendActivity: (resource, batch, before = 0) => {
            if (batch.length === 0) {
                return;
            }

            const arrived = named(batch);

            set((state) => {
                const { dropped, kept } = trimmed([...(state.entries[resource] ?? []), ...arrived]);

                return {
                    droppedCount: counted(state.droppedCount, resource, before + dropped),
                    entries: { ...state.entries, [resource]: kept },
                };
            });
        },
        /** What arrived while the view was open goes with the view. Nothing on disk moves. */
        clearActivity: (resource) => {
            set((state) => ({
                droppedCount: without(state.droppedCount, resource),
                entries: without(state.entries, resource),
                narrowings: unheld(state.narrowings, resource),
            }));
        },
        trimActivity: () => {
            const limit = activityKept.getState().entries;

            set((state) => trimmedAll(state, limit));
        },
        setNarrowing: (resource, narrowing) => {
            set((state) => ({
                narrowings: { ...state.narrowings, [resource]: narrowing },
            }));
        },
        reset: () => {
            set(initialActivitySlice());
        },
    };
}

export function createActivityStore(): ActivityStoreApi {
    return createStore<ActivityStore>()((set) => ({
        ...initialActivitySlice(),
        ...actionsFor(set),
    }));
}

export const activityStore = scopeToOrigin(createActivityStore());
