import { ACTIVITY_WINDOW_BYTES } from '@mandor/ipc';
import type { ResourceUri } from '@mandor/schema';
import { dropOriginState } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { NewActivityEntry } from '../../../src/renderer/activity/activity-entry.js';
import { activityKept } from '../../../src/renderer/activity/activity-kept.js';
import {
    activityStore,
    createActivityStore,
    type ActivityStoreApi,
} from '../../../src/renderer/activity/activity-store.js';
import { selectActivityFor } from '../../../src/renderer/activity/select-activity-for.js';
import { selectDroppedFor } from '../../../src/renderer/activity/select-dropped-for.js';

const ALPHA = 'mandor://demo/payments/connection/alpha';
const BETA = 'mandor://demo/payments/connection/beta';
const HEAVY = Math.ceil(ACTIVITY_WINDOW_BYTES * 0.6);
const INTERVAL = 100;

function one(at: number, bytes = 8): NewActivityEntry[] {
    return [{ at, bytes, detail: { at, code: 'unknown' }, kind: 'connection-fault' }];
}

function arrivals(store: ActivityStoreApi, resource: ResourceUri): number[] {
    return selectActivityFor(resource)(store.getState()).map((each) => each.at);
}

function changesOf(store: ActivityStoreApi): () => number {
    let changes = 0;

    store.subscribe(() => {
        changes += 1;
    });

    return () => changes;
}

function cover(hidden: boolean): void {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
    document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    activityStore.getState().reset();
    activityKept.setState(activityKept.getInitialState());
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('the pace the timeline is fed at', () => {
    it('gathers what arrives within an interval into one change, in order', () => {
        const store = createActivityStore(INTERVAL);
        const changes = changesOf(store);

        store.getState().appendActivity(ALPHA, one(0));
        store.getState().appendActivity(ALPHA, one(1), 2);
        store.getState().appendActivity(BETA, one(2));
        store.getState().appendActivity(ALPHA, one(3));

        expect(arrivals(store, ALPHA)).toEqual([0]);
        expect(changes()).toBe(1);

        vi.advanceTimersByTime(INTERVAL);

        expect(arrivals(store, ALPHA)).toEqual([0, 1, 3]);
        expect(arrivals(store, BETA)).toEqual([2]);
        expect(selectDroppedFor(ALPHA)(store.getState())).toBe(2);
        expect(changes()).toBe(2);
    });

    it('keeps the pace while batches keep coming, and takes one at once after a pause', () => {
        const store = createActivityStore(INTERVAL);

        store.getState().appendActivity(ALPHA, one(0));
        store.getState().appendActivity(ALPHA, one(1));
        vi.advanceTimersByTime(INTERVAL);
        store.getState().appendActivity(ALPHA, one(2));

        expect(arrivals(store, ALPHA)).toEqual([0, 1]);

        vi.advanceTimersByTime(INTERVAL * 3);
        store.getState().appendActivity(ALPHA, one(3));

        expect(arrivals(store, ALPHA)).toEqual([0, 1, 2, 3]);
    });

    it('holds what arrives while the window is not seen, and shows it when it is back', () => {
        const store = createActivityStore(INTERVAL);
        const changes = changesOf(store);

        store.getState().appendActivity(ALPHA, one(0));
        store.getState().appendActivity(ALPHA, one(1));
        cover(true);
        store.getState().appendActivity(BETA, one(2));
        vi.advanceTimersByTime(INTERVAL * 10);

        expect(changes()).toBe(1);

        cover(false);

        expect(arrivals(store, ALPHA)).toEqual([0, 1]);
        expect(arrivals(store, BETA)).toEqual([2]);
        expect(changes()).toBe(2);
    });

    it('holds no more than the list keeps, and counts what it lets go', () => {
        const store = createActivityStore(INTERVAL);

        activityKept.setState({ entries: 2 });
        store.getState().appendActivity(ALPHA, one(0));
        cover(true);

        for (const at of [1, 2, 3, 4, 5]) {
            store.getState().appendActivity(ALPHA, one(at));
        }

        cover(false);

        expect(arrivals(store, ALPHA)).toEqual([4, 5]);
        expect(selectDroppedFor(ALPHA)(store.getState())).toBe(4);
    });

    it('lets go of what was there before an entry it could not hold', () => {
        const store = createActivityStore(INTERVAL);

        store.getState().appendActivity(ALPHA, one(0));
        store.getState().appendActivity(ALPHA, one(1, HEAVY));
        store.getState().appendActivity(ALPHA, one(2, HEAVY));
        vi.advanceTimersByTime(INTERVAL);

        expect(arrivals(store, ALPHA)).toEqual([2]);
        expect(selectDroppedFor(ALPHA)(store.getState())).toBe(2);
    });

    it('takes in what it holds when asked to', () => {
        const store = createActivityStore(INTERVAL);

        store.getState().appendActivity(ALPHA, one(0));
        store.getState().appendActivity(ALPHA, one(1));
        store.getState().flushActivity();

        expect(arrivals(store, ALPHA)).toEqual([0, 1]);
    });

    it('forgets what it holds of a timeline that is cleared', () => {
        const store = createActivityStore(INTERVAL);

        store.getState().appendActivity(ALPHA, one(0));
        store.getState().appendActivity(ALPHA, one(1));
        store.getState().appendActivity(BETA, one(2));
        store.getState().clearActivity(ALPHA);
        vi.advanceTimersByTime(INTERVAL);

        expect(arrivals(store, ALPHA)).toEqual([]);
        expect(arrivals(store, BETA)).toEqual([2]);
    });

    it('forgets what the window store holds when the origin is left', () => {
        activityStore.getState().appendActivity(ALPHA, one(0));
        activityStore.getState().appendActivity(ALPHA, one(1));
        dropOriginState();
        vi.advanceTimersByTime(INTERVAL);

        expect(arrivals(activityStore, ALPHA)).toEqual([]);
    });
});
