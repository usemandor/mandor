import type { ResourceUri } from '@mandor/schema';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import type { ActivityEntry, NewActivityEntry } from './activity-entry.js';
import { activityKept } from './activity-kept.js';
import { initialActivitySlice, type ActivitySlice } from './activity.slice.js';
import type { TimelineNarrowing } from './lib/timeline-narrowing.js';

/**
 * Entries arrive from main in batches and the panel renders virtualized over this buffer. Two
 * caps hold it, both as the person chose: one on how many entries it keeps, one on what they
 * weigh. A resource that talks without pause trips the first, one that says little but enormous
 * trips the second, and either way the oldest entries are dropped instead of the renderer growing
 * without bound. Main hears the weight too, so a heavy batch crosses with only the tail kept
 * here.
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
    /** Drops from every resource what is past what is kept now, as a lower setting asks. */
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
function trimmed(buffer: ActivityEntry[]): Trimmed {
    const { bytes, entries } = activityKept.getState();
    let held = weightOf(buffer);
    let start = 0;

    while (start < buffer.length - 1 && (buffer.length - start > entries || held > bytes)) {
        held -= buffer[start]?.bytes ?? 0;
        start += 1;
    }

    return { dropped: start, kept: start === 0 ? buffer : buffer.slice(start) };
}

/** The counts with one more resource's dropped entries added, the same object when none were. */
function counted(
    counts: Record<ResourceUri, number>,
    resource: ResourceUri,
    dropped: number,
): Record<ResourceUri, number> {
    return dropped === 0 ? counts : { ...counts, [resource]: (counts[resource] ?? 0) + dropped };
}

/** Every buffer past either cap trimmed, with what that dropped added to the counts. */
function trimmedAll(state: ActivitySlice): Pick<ActivitySlice, 'droppedCount' | 'entries'> {
    const pruned = Object.entries(state.entries).map(([resource, buffer]) => ({
        resource,
        ...trimmed(buffer),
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
            }));
        },
        trimActivity: () => {
            set(trimmedAll);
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
