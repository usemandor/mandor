import type { Connection, SubscriptionEntry } from '@mandor/schema';

import { connectionsStore } from '../connections-store.js';
import { scheduleConnectionWrite } from './pending-connection-write.js';

/** Turns one subscription of a connection on or off, and saves it. */
export function switchSubscription(
    connection: Connection,
    entry: SubscriptionEntry,
    enabled: boolean,
): void {
    const workspaceId = connectionsStore.getState().homes[connection.id];
    const subscriptions = (connection.subscriptions ?? []).map((each) =>
        each === entry ? { ...each, enabled } : each,
    );

    if (workspaceId !== undefined) {
        scheduleConnectionWrite({ workspaceId }, connection, { subscriptions });
    }
}
