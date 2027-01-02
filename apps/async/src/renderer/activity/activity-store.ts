import type { ResourceUri } from '@mandor/schema';
import { onOriginLeft, scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import type { AckAnswer, ActivityEntry, NewActivityEntry } from './activity-entry.js';
import { createActivityPace, type Waiting } from './activity-pace.js';
import { initialActivitySlice, type ActivitySlice } from './activity.slice.js';
import { answeredIn } from './lib/answered-in.js';
import { publishesConfirmed } from './lib/publishes-confirmed.js';
import { staleAcksDropped } from './lib/stale-acks-dropped.js';
import type { TimelineNarrowing } from './lib/timeline-narrowing.js';
import { unsentMarked } from './lib/unsent-marked.js';
import { trimmedBuffer } from './trimmed-buffer.js';

/**
 * Entries arrive from main in batches and the panel renders virtualized over this buffer. Two
 * caps hold it, both as the person chose: one on how many entries it keeps, one on what they
 * weigh. A resource that talks without pause trips the first, one that says little but enormous
 * trips the second, and either way the oldest entries are dropped instead of the renderer growing
 * without bound. Main hears the weight too, so a heavy batch crosses with only the tail kept
 * here.
 *
 * The window store takes its batches in at a pace, so how often it changes does not grow with
 * how many connections talk.
 */
const ACTIVITY_PACE_MS = 100;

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
    /** Takes in now what waits for the next change. */
    flushActivity: () => void;
    clearActivity: (resource: ResourceUri) => void;
    /** Drops from every resource what is past what is kept now, as a lower setting asks. */
    trimActivity: () => void;
    setNarrowing: (resource: ResourceUri, narrowing: TimelineNarrowing) => void;
    /** Says on its line, whichever timeline holds it, what was told of a message. */
    answerMessage: (entryId: string, answer: AckAnswer, confirmed: boolean) => void;
    reset: () => void;
};

export type ActivityStore = ActivityActions & ActivitySlice;
export type ActivityStoreApi = StoreApi<ActivityStore>;

function without<T>(entries: Record<string, T>, key: string): Record<string, T> {
    return Object.fromEntries(Object.entries(entries).filter(([each]) => each !== key));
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

/** Every buffer past either cap trimmed, with what that dropped added to the counts. */
function trimmedAll(state: ActivitySlice): Pick<ActivitySlice, 'droppedCount' | 'entries'> {
    const pruned = Object.entries(state.entries).map(([resource, buffer]) => ({
        resource,
        ...trimmedBuffer(buffer),
    }));

    return {
        droppedCount: pruned.reduce(
            (counts, each) => counted(counts, each.resource, each.dropped),
            state.droppedCount,
        ),
        entries: Object.fromEntries(pruned.map((each) => [each.resource, each.kept])),
    };
}

/** Every timeline that waited, with what it waited with taken in. */
function arrivedIn(
    state: ActivitySlice,
    waiting: ReadonlyMap<ResourceUri, Waiting>,
): Pick<ActivitySlice, 'droppedCount' | 'entries'> {
    const entries = { ...state.entries };
    let droppedCount = state.droppedCount;

    for (const [resource, arrived] of waiting) {
        const before = state.entries[resource] ?? [];
        const stood = arrived.cut ? [] : before;
        const taken = publishesConfirmed(unsentMarked([...stood, ...arrived.entries]));
        const merged = staleAcksDropped(taken);
        const { dropped, kept } = trimmedBuffer(merged);
        const gone = arrived.dropped + before.length - stood.length + dropped;

        entries[resource] = kept;
        droppedCount = counted(droppedCount, resource, gone);
    }

    return { droppedCount, entries };
}

/** Every timeline, with the one that holds the message saying what was told of it. */
function answeredAll(
    entries: ActivitySlice['entries'],
    entryId: string,
    answer: AckAnswer,
    confirmed: boolean,
): ActivitySlice['entries'] {
    return Object.fromEntries(
        Object.entries(entries).map(([resource, buffer]) => [
            resource,
            answeredIn(buffer, entryId, answer, confirmed),
        ]),
    );
}

function actionsFor(set: ActivityStoreApi['setState'], interval: number): ActivityActions {
    let sequence = 0;
    const pace = createActivityPace(interval, (waiting) => {
        set((state) => arrivedIn(state, waiting));
    });

    function named(batch: readonly NewActivityEntry[]): ActivityEntry[] {
        return batch.map((each) => {
            sequence += 1;

            return { ...each, id: String(sequence) };
        });
    }

    return {
        appendActivity: (resource, batch, before = 0) => {
            if (batch.length > 0) {
                pace.take(resource, named(batch), before);
            }
        },
        flushActivity: () => {
            pace.flush();
        },
        /** What arrived while the view was open goes with the view. Nothing on disk moves. */
        clearActivity: (resource) => {
            pace.forget(resource);
            set((state) => ({
                droppedCount: without(state.droppedCount, resource),
                entries: without(state.entries, resource),
                narrowings: unheld(state.narrowings, resource),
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
        answerMessage: (entryId, answer, confirmed) => {
            set(({ entries }) => ({ entries: answeredAll(entries, entryId, answer, confirmed) }));
        },
        reset: () => {
            pace.clear();
            set(initialActivitySlice());
        },
    };
}

/** A store that takes each batch in as it comes, unless given an interval to pace them by. */
export function createActivityStore(interval = 0): ActivityStoreApi {
    return createStore<ActivityStore>()((set) => ({
        ...initialActivitySlice(),
        ...actionsFor(set, interval),
    }));
}

export const activityStore = scopeToOrigin(createActivityStore(ACTIVITY_PACE_MS));

// What still waits belongs to the origin being left.
onOriginLeft(() => {
    activityStore.getState().reset();
});
