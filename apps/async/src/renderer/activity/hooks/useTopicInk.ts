import { use } from 'react';
import { useStore } from 'zustand';

import { connectionsStore } from '../../features/connections/connections-store.js';
import { liveBrokerStore } from '../../features/connections/live-broker-store.js';
import { SUBSCRIPTION_TONES } from '../../features/connections/lib/subscription-tones.js';
import type { ConnectionMessage } from '../activity-entry.js';
import { TimelineConnectionContext } from '../connection-of-timeline.js';
import { coloredSubscriptionOf } from '../lib/subscription-of-topic.js';

/** The ink of the name a received frame is filed under: its subscription's color, if it has one. */
export function useTopicInk(message: ConnectionMessage): string | undefined {
    const { direction, event, subscribedTo } = message;
    const connectionId = use(TimelineConnectionContext);
    // Only what arrived came in through a subscription.
    const arrived = { in: { event, subscribedTo }, out: {} }[direction];
    const filters = useStore(
        liveBrokerStore,
        (kept) => kept.byConnection[connectionId ?? '']?.filters,
    );
    const color = useStore(connectionsStore, (state) => {
        const connection = state.connections.find(({ id }) => id === connectionId);

        return coloredSubscriptionOf(connection, arrived, filters)?.color;
    });

    return color === undefined ? undefined : SUBSCRIPTION_TONES[color];
}
