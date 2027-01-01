import { ACTIVITY_WINDOW_BYTES } from '@mandor/ipc';
import { afterEach, describe, expect, it } from 'vitest';

import type { NewActivityEntry } from '../../../src/renderer/activity/activity-entry.js';
import {
    ACTIVITY_KEPT_AT_FIRST,
    activityKept,
} from '../../../src/renderer/activity/activity-kept.js';
import { createActivityStore } from '../../../src/renderer/activity/activity-store.js';
import { SHOW_ALL_NARROWING } from '../../../src/renderer/activity/lib/timeline-narrowing.js';
import { selectNarrowingFor } from '../../../src/renderer/activity/select-narrowing-for.js';
import { selectActivityFor } from '../../../src/renderer/activity/select-activity-for.js';
import { selectDroppedFor } from '../../../src/renderer/activity/select-dropped-for.js';
import { messageEntryOf } from '../support/activity-entries.js';

const ALPHA = 'mandor://demo/payments/connection/alpha';
const BETA = 'mandor://demo/payments/connection/beta';

function entry(index: number, bytes = 8): NewActivityEntry {
    return { at: index, bytes, detail: { at: index, code: 'unknown' }, kind: 'connection-fault' };
}

function batch(size: number, from = 0, bytes = 8): NewActivityEntry[] {
    return Array.from({ length: size }, (_, offset) => entry(from + offset, bytes));
}

afterEach(() => {
    activityKept.setState(activityKept.getInitialState());
});

describe('the activity buffer', () => {
    /** Two resources are two timelines: what one socket says never shows up under another. */
    it('keeps the buffer of each resource apart', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(2));
        store.getState().appendActivity(BETA, batch(1, 100));

        expect(selectActivityFor(ALPHA)(store.getState())).toHaveLength(2);
        expect(selectActivityFor(BETA)(store.getState())).toHaveLength(1);
    });

    /** Main tells a send when it is handed over, and that it never left once the line drops. */
    it('turns the line of a send into one that never left, and adds none for it', () => {
        const store = createActivityStore();
        const sent = messageEntryOf({ direction: 'out', sendId: 1 });
        const word = messageEntryOf({
            data: '',
            direction: 'out',
            sendId: 1,
            unsent: true,
        });

        store.getState().appendActivity(ALPHA, [sent]);
        store.getState().appendActivity(ALPHA, [word]);

        const kept = selectActivityFor(ALPHA)(store.getState());

        expect(kept).toHaveLength(1);
        expect(kept[0]?.detail).toMatchObject({ data: 'hola', unsent: true });
    });

    /** Two identical frames are two rows, so the list needs a name the buffer gives out. */
    it('names every entry it takes in', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, [entry(1), entry(1)]);

        const ids = selectActivityFor(ALPHA)(store.getState()).map((each) => each.id);

        expect(new Set(ids).size).toBe(2);
    });

    it('keeps what it was handed beside the name it gave', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, [entry(7)]);

        expect(selectActivityFor(ALPHA)(store.getState())[0]).toMatchObject({
            at: 7,
            bytes: 8,
            detail: { at: 7, code: 'unknown' },
            kind: 'connection-fault',
        });
    });

    /** The cap is what keeps a busy socket from growing renderer memory without bound. */
    it('drops the oldest entries when a batch overflows the entry cap', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(ACTIVITY_KEPT_AT_FIRST + 10));

        const entries = selectActivityFor(ALPHA)(store.getState());

        expect(entries).toHaveLength(ACTIVITY_KEPT_AT_FIRST);
        expect(entries[0]).toMatchObject({ at: 10 });
    });

    it('keeps as many entries as the person chose to keep', () => {
        const store = createActivityStore();

        activityKept.setState({ entries: 1000 });
        store.getState().appendActivity(ALPHA, batch(1010));

        expect(selectActivityFor(ALPHA)(store.getState())).toHaveLength(1000);
    });

    /** A lower setting is felt at once, not at the next frame of each connection. */
    it('drops at once what is past a lower count, and leaves a timeline within it as it was', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(300));
        store.getState().appendActivity(BETA, batch(100, 1000));

        const beta = selectActivityFor(BETA)(store.getState());

        activityKept.setState({ entries: 200 });
        store.getState().trimActivity();

        expect(selectActivityFor(ALPHA)(store.getState())).toHaveLength(200);
        expect(selectActivityFor(ALPHA)(store.getState())[0]).toMatchObject({ at: 100 });
        expect(selectActivityFor(BETA)(store.getState())).toBe(beta);
    });

    /** A talkative server sends few frames and many bytes: the second cap is what holds it. */
    it('drops the oldest entries when the buffer outgrows the byte cap', () => {
        const store = createActivityStore();
        const heavy = ACTIVITY_WINDOW_BYTES / 4;

        store.getState().appendActivity(ALPHA, batch(6, 0, heavy));

        const entries = selectActivityFor(ALPHA)(store.getState());
        const held = entries.reduce((total, each) => total + each.bytes, 0);

        expect(held).toBeLessThanOrEqual(ACTIVITY_WINDOW_BYTES);
        expect(entries[entries.length - 1]).toMatchObject({ at: 5 });
    });

    /** One entry over the whole cap is still shown: dropping it would hide what arrived. */
    it('keeps the newest entry even when it is larger than the byte cap', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, [entry(1, ACTIVITY_WINDOW_BYTES * 2)]);

        expect(selectActivityFor(ALPHA)(store.getState())).toHaveLength(1);
    });

    it('frees the buffer of one resource and leaves the rest alone', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(2));
        store.getState().appendActivity(BETA, batch(2));
        store.getState().clearActivity(ALPHA);

        expect(selectActivityFor(ALPHA)(store.getState())).toEqual([]);
        expect(selectActivityFor(BETA)(store.getState())).toHaveLength(2);
    });

    it('lets go of the operation a view was held to when it is cleared, and of nothing else', () => {
        const store = createActivityStore();
        const narrowing = { ...SHOW_ALL_NARROWING, operationId: 'gone', query: 'pago' };

        store.getState().setNarrowing(ALPHA, narrowing);
        store.getState().appendActivity(ALPHA, batch(1));
        store.getState().clearActivity(ALPHA);
        store.getState().clearActivity(BETA);

        expect(store.getState().narrowings[ALPHA]).toEqual({ ...narrowing, operationId: null });
        expect(store.getState().narrowings[BETA]).toBeUndefined();
    });

    it('empties every buffer when the window changes what it is looking at', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(2));
        store.getState().reset();

        expect(selectActivityFor(ALPHA)(store.getState())).toEqual([]);
    });

    /** A stable empty reference: a quiet resource must not redraw the panel on every batch. */
    it('answers with the same empty buffer for every resource that has none', () => {
        const store = createActivityStore();

        expect(selectActivityFor(ALPHA)(store.getState())).toBe(
            selectActivityFor(BETA)(store.getState()),
        );
    });

    it('ignores an empty batch instead of touching the buffer', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(2));

        const before = selectActivityFor(ALPHA)(store.getState());

        store.getState().appendActivity(ALPHA, []);

        expect(selectActivityFor(ALPHA)(store.getState())).toBe(before);
    });
});

describe('what the activity buffer let go of', () => {
    /** The list can only say how many are missing if the buffer counts them as it drops them. */
    it('counts the entries a batch pushed past the entry cap, exactly', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(ACTIVITY_KEPT_AT_FIRST + 10));

        expect(store.getState().droppedCount[ALPHA]).toBe(10);
    });

    /** Main cuts a flood before it crosses: those frames are missing from the timeline too. */
    it('adds the frames main left behind to what the buffer itself let go of', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(ACTIVITY_KEPT_AT_FIRST + 10), 40);

        expect(store.getState().droppedCount[ALPHA]).toBe(50);
    });

    it('adds what each later batch pushed out to what it already counted', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(ACTIVITY_KEPT_AT_FIRST + 10));
        store.getState().appendActivity(ALPHA, batch(5, 1000));

        expect(store.getState().droppedCount[ALPHA]).toBe(15);
    });

    it('counts the entries the byte cap let go of, as many as it took to hold again', () => {
        const store = createActivityStore();

        // Six at a quarter of the cap: four weigh the cap itself and stay, two leave.
        store.getState().appendActivity(ALPHA, batch(6, 0, ACTIVITY_WINDOW_BYTES / 4));

        expect(store.getState().droppedCount[ALPHA]).toBe(2);
    });

    it('counts what a lower setting drops at once, and nothing of a timeline within it', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(300));
        store.getState().appendActivity(BETA, batch(100, 1000));
        activityKept.setState({ entries: 200 });
        store.getState().trimActivity();

        expect(store.getState().droppedCount[ALPHA]).toBe(100);
        expect(store.getState().droppedCount[BETA]).toBeUndefined();
    });

    it('counts nothing while the buffer holds everything that arrived', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(ACTIVITY_KEPT_AT_FIRST));
        store.getState().appendActivity(BETA, [entry(1, ACTIVITY_WINDOW_BYTES * 2)]);

        expect(selectDroppedFor(ALPHA)(store.getState())).toBe(0);
        expect(selectDroppedFor(BETA)(store.getState())).toBe(0);
    });

    it('goes back to zero with the buffer it was counted for, and only with that one', () => {
        const store = createActivityStore();

        store.getState().appendActivity(ALPHA, batch(ACTIVITY_KEPT_AT_FIRST + 10));
        store.getState().appendActivity(BETA, batch(ACTIVITY_KEPT_AT_FIRST + 3, 1000));
        store.getState().clearActivity(ALPHA);

        expect(selectDroppedFor(ALPHA)(store.getState())).toBe(0);
        expect(selectDroppedFor(BETA)(store.getState())).toBe(3);

        store.getState().reset();

        expect(store.getState().droppedCount).toEqual({});
    });
});

describe('the narrowing of a timeline', () => {
    /** The filter is view state of the resource, like its buffer: a tab moved between groups keeps it. */
    it('keeps the narrowing of each resource apart', () => {
        const store = createActivityStore();

        store.getState().setNarrowing(ALPHA, {
            query: 'alpha',
            schemaOnly: true,
            keepalive: false,
            operationId: null,
            sides: { inbound: false, other: true, outbound: true },
        });

        expect(selectNarrowingFor(ALPHA)(store.getState()).query).toBe('alpha');
        expect(selectNarrowingFor(BETA)(store.getState()).query).toBe('');
    });

    it('answers with the resting narrowing for a resource the head never touched', () => {
        const store = createActivityStore();

        const resting = selectNarrowingFor(ALPHA)(store.getState());

        expect(resting).toEqual({
            query: '',
            schemaOnly: false,
            keepalive: false,
            operationId: null,
            sides: { inbound: true, other: true, outbound: true },
        });
        // A stable reference: a quiet resource must not redraw the panel on every batch.
        expect(selectNarrowingFor(BETA)(store.getState())).toBe(resting);
    });

    /** Clearing what arrived says nothing about what the head is asking for. */
    it('keeps the narrowing when the buffer of the resource is cleared', () => {
        const store = createActivityStore();

        store.getState().setNarrowing(ALPHA, {
            query: 'alpha',
            schemaOnly: false,
            keepalive: false,
            operationId: null,
            sides: { inbound: true, other: true, outbound: false },
        });
        store.getState().appendActivity(ALPHA, batch(2));
        store.getState().clearActivity(ALPHA);

        expect(selectNarrowingFor(ALPHA)(store.getState()).query).toBe('alpha');
    });

    it('hands every narrowing back when the window changes what it is looking at', () => {
        const store = createActivityStore();

        store.getState().setNarrowing(ALPHA, {
            query: 'alpha',
            schemaOnly: true,
            keepalive: false,
            operationId: null,
            sides: { inbound: true, other: false, outbound: true },
        });
        store.getState().reset();

        expect(selectNarrowingFor(ALPHA)(store.getState()).query).toBe('');
    });
});
