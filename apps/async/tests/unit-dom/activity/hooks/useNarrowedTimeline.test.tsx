import { createConnection, type Connection } from '@mandor/schema';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { activityStore } from '../../../../src/renderer/activity/activity-store.js';
import { useNarrowedTimeline } from '../../../../src/renderer/activity/hooks/useNarrowedTimeline.js';
import { RESTING_NARROWING } from '../../../../src/renderer/activity/lib/timeline-narrowing.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import { liveBrokerStore } from '../../../../src/renderer/features/connections/live-broker-store.js';
import { messageEntryOf } from '../../support/activity-entries.js';

const RESOURCE = 'connection://events/plant';
const LINE = { destination: 'plant/{{area}}', enabled: true };

const ENTRIES = [
    messageEntryOf({ event: 'plant/1' }, 'one'),
    messageEntryOf({ event: 'plant/2' }, 'two'),
    messageEntryOf({ event: 'office' }, 'office'),
];

function ask(subscriptions: Connection['subscriptions']): void {
    const connection = createConnection({
        id: 'plant',
        name: 'Plant',
        transport: 'mqtt',
        url: 'mqtt://127.0.0.1:1883',
    });

    connectionsStore.getState().upsertConnection({ ...connection, subscriptions });
}

function grant(filter: string): void {
    liveBrokerStore.getState().hear({
        connectionId: 'plant',
        environmentId: null,
        records: [],
        subscriptions: [{ destination: LINE.destination, filter, outcome: 'subscribed' }],
    });
}

function held() {
    activityStore
        .getState()
        .setNarrowing(RESOURCE, { ...RESTING_NARROWING, topicFilter: LINE.destination });

    const { result } = renderHook(() => useNarrowedTimeline(ENTRIES, RESOURCE, 'plant'));

    return () => result.current.visible.map(({ id }) => id);
}

beforeEach(() => {
    connectionsStore.getState().reset();
    liveBrokerStore.getState().reset();
    activityStore.getState().reset();
    ask([LINE]);
    grant('plant/1');
});

describe('a timeline held to a subscription (useNarrowedTimeline)', () => {
    it('follows the line to the filter it asks for now, not the one it was pressed with', () => {
        const visible = held();

        expect(visible()).toEqual(['one']);

        act(() => {
            grant('plant/2');
        });

        expect(visible()).toEqual(['two']);
    });

    /** Nothing on screen would say the timeline is held, and every new message would be missing. */
    it('is let go once the connection no longer has the line', () => {
        const visible = held();

        act(() => {
            ask([{ destination: 'office', enabled: true }]);
        });

        expect(visible()).toEqual(['one', 'two', 'office']);
    });

    it('stays held while the line is only switched off', () => {
        const visible = held();

        act(() => {
            ask([{ ...LINE, enabled: false }]);
        });

        expect(visible()).toEqual(['one']);
    });
});
