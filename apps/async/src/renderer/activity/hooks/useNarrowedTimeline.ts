import type { ResourceUri, SubscriptionEntry } from '@mandor/schema';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { connectionsStore } from '../../features/connections/connections-store.js';
import { liveBrokerStore } from '../../features/connections/live-broker-store.js';
import {
    liveOperationsStore,
    NO_LIVE_OPERATIONS,
} from '../../operation-composer/live-operations-store.js';
import type { ActivityEntry } from '../activity-entry.js';
import {
    narrowTimeline,
    standingNarrowing,
    type TimelineNarrowing,
} from '../lib/timeline-narrowing.js';
import { selectNarrowingFor } from '../select-narrowing-for.js';
import { useActivityStore } from './useActivityStore.js';
import { useSchemaOffenders } from './useSchemaOffenders.js';

const NO_SUBSCRIPTIONS: readonly SubscriptionEntry[] = [];

type NarrowedTimeline = {
    /** What the head says: as the person left it, less what it can no longer hold to. */
    narrowing: TimelineNarrowing;
    visible: readonly ActivityEntry[];
};

/**
 * The timeline of a resource as its head leaves it. A subscription is held by the line that asks
 * for it, as it is written; what came in through it is found by the filter the broker was given.
 */
export function useNarrowedTimeline(
    entries: readonly ActivityEntry[],
    resource: ResourceUri,
    connectionId = '',
): NarrowedTimeline {
    const kept = useActivityStore(selectNarrowingFor(resource));
    const alive = useStore(
        liveOperationsStore,
        (state) => state.byConnection[connectionId] ?? NO_LIVE_OPERATIONS,
    );
    const subscriptions = useStore(
        connectionsStore,
        (state) =>
            state.connections.find(({ id }) => id === connectionId)?.subscriptions ??
            NO_SUBSCRIPTIONS,
    );
    const filters = useStore(liveBrokerStore, (state) => state.byConnection[connectionId]?.filters);
    const narrowing = useMemo(
        () => standingNarrowing(kept, { alive, entries, subscriptions }),
        [alive, entries, kept, subscriptions],
    );
    const offenders = useSchemaOffenders(entries, narrowing.schemaOnly);
    const visible = useMemo(() => {
        const { topicFilter: line } = narrowing;
        const topicFilter = line === undefined ? undefined : (filters?.[line] ?? line);

        return narrowTimeline(entries, { ...narrowing, topicFilter }, offenders);
    }, [entries, filters, narrowing, offenders]);

    return { narrowing, visible };
}
