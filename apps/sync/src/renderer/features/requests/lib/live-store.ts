import { LatestEvents } from '@mandor/event-stream';
import type { RequestLive } from '@mandor/ipc';
import type { HttpResponse } from '@mandor/schema';
import { fireAndForget, scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { syncBridge } from '../../../app/sync-bridge.js';
import {
    HEARD_BOUNDS,
    type HeardEvent,
    type HeardList,
} from '../../../response/lib/heard-events.js';
import { followShownSends, shownRuns } from './follow-shown-sends.js';

/** What the window has heard of one send while its answer arrived. */
type LiveRun = {
    /** When the send left, on the clock of the window: what its running time is counted from. */
    startedAt: number;
    /** The answer with nothing of its body, once it said it brings events. */
    head?: HttpResponse | undefined;
    heard: HeardList;
    transferredBytes: number;
    /** The events held, under their ceiling. */
    latest: LatestEvents<HeardEvent>;
    /** How many events main sent and how many it left behind. */
    received: number;
    leftBehind: number;
};

type LiveState = { runs: Record<string, LiveRun> };

type LiveActions = {
    /** A send is leaving: what is heard of it is kept from now on. */
    expect: (sendId: string) => void;
    receive: (push: RequestLive) => void;
    /** Lets go of every send no resource shows any more. */
    keep: (sendIds: ReadonlySet<string>) => void;
    reset: () => void;
};

type LiveStore = LiveActions & LiveState;

type Batch = Extract<RequestLive, { kind: 'events' }>;

function newRun(): LiveRun {
    return {
        startedAt: performance.now(),
        heard: { events: [], dropped: 0, oversized: 0 },
        transferredBytes: 0,
        latest: new LatestEvents<HeardEvent>(HEARD_BOUNDS),
        received: 0,
        leftBehind: 0,
    };
}

/** The run with one more batch: the list is a copy, so a reader sees that it changed. */
function withBatch(run: LiveRun, batch: Batch): LiveRun {
    const leftBehind = run.leftBehind + batch.dropped;
    const before = leftBehind + run.received + 1;
    // What main left behind came between the two batches: nothing says how long before this one.
    const last = batch.dropped === 0 ? run.latest.events.at(-1)?.at : undefined;

    run.latest.add(
        batch.events.map((event, index) => {
            const previous = index === 0 ? last : batch.events[index - 1]?.at;

            return {
                ...event,
                seq: before + index,
                sinceMs: previous === undefined ? undefined : Math.max(0, event.at - previous),
            };
        }),
    );

    return {
        ...run,
        heard: {
            events: run.latest.events.slice(),
            dropped: leftBehind + run.latest.dropped,
            oversized: run.heard.oversized + batch.oversized,
        },
        transferredBytes: batch.transferredBytes,
        received: run.received + batch.events.length,
        leftBehind,
    };
}

function received(run: LiveRun, push: RequestLive): LiveRun {
    if ('response' in push) {
        return { ...run, head: push.response };
    }

    return withBatch(run, push);
}

function actionsFor(set: StoreApi<LiveStore>['setState']): LiveActions {
    return {
        expect: (sendId) => {
            set((state) => ({ runs: { ...state.runs, [sendId]: newRun() } }));
        },
        receive: (push) => {
            set((state) => {
                const run = state.runs[push.sendId];

                return run === undefined
                    ? state
                    : { runs: { ...state.runs, [push.sendId]: received(run, push) } };
            });
        },
        keep: (sendIds) => {
            set((state) => ({ runs: shownRuns(state.runs, sendIds) }));
        },
        reset: () => {
            set({ runs: {} });
        },
    };
}

/**
 * What was heard of the sends, by the id of each. It lives outside the views, so a tab covered,
 * moved or split keeps its events; each send keeps no more than its ceiling, and one no resource
 * shows any more is let go.
 */
export const liveStore = scopeToOrigin(
    createStore<LiveStore>()((set) => ({
        runs: {},
        ...actionsFor(set),
    })),
);

/**
 * Stops in main an answer of events no tab shows any more: it may never end, and nothing on screen
 * could stop it. One that already ended has nothing left to stop.
 */
function letGo(sendId: string): void {
    fireAndForget(syncBridge.request.cancel({ sendId }));
}

/** The answers of events that were being shown and no resource shows now. */
function leftBehind(sendIds: ReadonlySet<string>): string[] {
    return Object.entries(liveStore.getState().runs)
        .filter(([sendId, { head }]) => head !== undefined && !sendIds.has(sendId))
        .map(([sendId]) => sendId);
}

/** Hears what arrives of every send. Mounted once by the window; gives back the way to stop. */
export function followLive(): () => void {
    const stopHearing = syncBridge.request.onLive((push) => {
        // Its tab closed before the answer said it brings events.
        if (liveStore.getState().runs[push.sendId] === undefined) {
            letGo(push.sendId);

            return;
        }

        liveStore.getState().receive(push);
    });

    return followShownSends(stopHearing, (sendIds) => {
        leftBehind(sendIds).forEach(letGo);
        liveStore.getState().keep(sendIds);
    });
}
