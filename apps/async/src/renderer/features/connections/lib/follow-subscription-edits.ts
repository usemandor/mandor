import type { Empty, Result, WsState } from '@mandor/ipc';
import type { Connection } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore, type ConnectionsStore } from '../connections-store.js';
import { reportFailure } from './report-failure.js';
import { subscriptionEditsOf } from './subscription-edits.js';

/** The states of a socket that takes a subscription now, or owes it to its next line. */
const LIVE: ReadonlySet<WsState> = new Set<WsState>(['connecting', 'open', 'reconnecting']);

/** What the broker answers is on the timeline already; a request main turns down is told too. */
function tell(connectionId: string, asked: Promise<Result<Empty>>): void {
    fireAndForget(
        asked.then((result) => {
            if (!result.ok) {
                reportFailure(connectionId, result.error);
            }
        }),
    );
}

/** Asks the open socket of a connection for what an edit switched on, and drops what it took off. */
function askEdits(before: Connection, after: Connection, workspaceId: string): void {
    const { asked, dropped } = subscriptionEditsOf(before, after);
    const connectionId = after.id;

    for (const destination of dropped) {
        tell(connectionId, asyncBridge.ws.unsubscribe({ connectionId, destination, workspaceId }));
    }

    for (const subscription of asked) {
        tell(connectionId, asyncBridge.ws.subscribe({ connectionId, subscription, workspaceId }));
    }
}

/**
 * Whether a socket is there to be told, or on its way. An open has its target from the moment it
 * is asked for, which is before it says any state: main holds what it hears meanwhile.
 */
function takesEdits(state: ConnectionsStore, connectionId: string): boolean {
    return (
        state.dialed[connectionId] !== undefined || LIVE.has(state.states[connectionId] ?? 'closed')
    );
}

function follow(state: ConnectionsStore, previous: ConnectionsStore): void {
    if (state.connections === previous.connections) {
        return;
    }

    for (const after of state.connections) {
        const before = previous.connections.find(({ id }) => id === after.id);
        const workspaceId = state.homes[after.id];

        if (
            takesEdits(state, after.id) &&
            before !== undefined &&
            before !== after &&
            workspaceId !== undefined
        ) {
            askEdits(before, after, workspaceId);
        }
    }
}

/** What is switched on a connection while it is open reaches its broker at once. */
export function followSubscriptionEdits(): () => void {
    return connectionsStore.subscribe(follow);
}
