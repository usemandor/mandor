import { useMessages } from '@mandor/i18n';
import type { WsState, WsStatePush } from '@mandor/ipc';
import type { ConnectionTransport } from '@mandor/schema';
import { selectTabShown, shellStore } from '@mandor/shell';
import { useToast } from '@mandor/ui';
import { useEffect, useEffectEvent } from 'react';

import type { NewActivityEntry } from '../../../activity/activity-entry.js';
import { activityStore } from '../../../activity/activity-store.js';
import { asyncBridge } from '../../../app/async-bridge.js';
import { followComposerEventMoves } from '../../../events/follow-composer-event-moves.js';
import { liveOperationsStore } from '../../../operation-composer/live-operations-store.js';
import { followOperationMoves } from '../../../operation-composer/follow-operation-moves.js';
import { trackOperationFrames } from '../../../operation-composer/track-operation-frames.js';
import { registerOutboundPort } from '../../../outbound/outbound-registry.js';
import { connectionsStore } from '../connections-store.js';
import { liveBrokerStore } from '../live-broker-store.js';
import { selectConnections, selectConnectionStateFor, selectTransportFor } from '../selectors.js';
import { connectionOutbound } from '../lib/connection-outbound.js';
import { connectionFaultEntry } from '../lib/connection-fault-entry.js';
import { connectionStatusEntry } from '../lib/connection-status-entry.js';
import { followSubscriptionEdits } from '../lib/follow-subscription-edits.js';
import { messageEntry } from '../lib/connection-message-entry.js';
import { openConnection } from '../lib/open-connection.js';
import { openConnectionResource } from '../lib/open-connection-resource.js';
import { useWorkspaceScope } from './useWorkspaceScope.js';

/**
 * The line a state push writes on the timeline: a retry says why the attempt before it failed,
 * any other push says whether the socket came up or went down — or nothing, on the way there.
 * Only a GraphQL socket explains itself by the code it closed with.
 */
function lineOfPush(push: WsStatePush, previous: WsState): NewActivityEntry | undefined {
    if (push.attempt !== undefined) {
        return connectionFaultEntry({
            reason: push.reason,
            closure: closureOf(push),
            answer: push.answer,
            transport: transportOf(push.connectionId),
        });
    }

    return connectionStatusEntry(previous, push.state, Date.now(), push.resumedAfter);
}

/**
 * The states a socket that was open lands on when it fell by itself. A close the reader asked for
 * goes through `closing` first, so it never reads as a fall.
 */
const FALLEN: ReadonlySet<WsState> = new Set<WsState>(['closed', 'error', 'reconnecting']);

/** Whether the code a socket closed with says why: only the GraphQL protocols give theirs meaning. */
const CLOSE_CODE_TELLS_WHY: Readonly<Record<ConnectionTransport, boolean>> = {
    graphql: true,
    grpc: false,
    mqtt: false,
    socketio: false,
    sse: false,
    stomp: false,
    websocket: false,
};

/** Whether a row of the timeline says, before the payload, the name the server gave: event, topic or destination. */
const ROWS_NAME_THEIR_EVENT: Readonly<Record<ConnectionTransport, boolean>> = {
    graphql: false,
    grpc: false,
    mqtt: true,
    socketio: false,
    sse: true,
    stomp: true,
    websocket: false,
};

/**
 * The states that end the operations of a socket for good. A drop that retries is not one: main
 * sends the live operations again once the socket is back, so the list keeps them meanwhile.
 */
const ENDS_OPERATIONS: ReadonlySet<WsState> = new Set<WsState>(['closing', 'error']);

/**
 * A gRPC call is not ended by an error: main ends each with a line of its own, and one that
 * outlived a GOAWAY goes on past it, still to be written to and cancelled.
 */
const ENDED_BY_LINES: ReadonlySet<ConnectionTransport | undefined> = new Set(['grpc']);

/** Each dial asks its subscriptions anew: what the socket before was granted is over. */
const ENDS_SUBSCRIPTIONS: ReadonlySet<WsState> = new Set<WsState>([
    'closed',
    'closing',
    'connecting',
    'error',
    'reconnecting',
]);

function transportOf(connectionId: string): ConnectionTransport | undefined {
    return selectTransportFor(connectionId)(connectionsStore.getState());
}

function endsOperations({ connectionId, state }: WsStatePush): boolean {
    const outlives = state === 'error' && ENDED_BY_LINES.has(transportOf(connectionId));

    return ENDS_OPERATIONS.has(state) && !outlives;
}

function closureOf(push: WsStatePush): WsStatePush['closure'] {
    const transport = transportOf(push.connectionId);

    if (transport === undefined || !CLOSE_CODE_TELLS_WHY[transport]) {
        return undefined;
    }

    return push.closure;
}

/** A socket let go for a namesake of another workspace has nothing to say here any more. */
function isReleased(connectionId: string): boolean {
    return connectionsStore.getState().released[connectionId] === true;
}

function followSocketStates(onFallen: (connectionId: string) => void): () => void {
    return asyncBridge.ws.onState((push) => {
        // The one dialled next starts by connecting: that push is the first that is not of the old.
        if (isReleased(push.connectionId) && push.state !== 'connecting') {
            return;
        }

        const previous = selectConnectionStateFor(push.connectionId)(connectionsStore.getState());

        connectionsStore
            .getState()
            .setConnectionState(push.connectionId, push.state, push.attempt, push.waitMs);
        // Every push says again whether the tries ran out: the next one that does not, takes it.
        connectionsStore.getState().setRevivable(push.connectionId, push.exhausted === true);

        if (ENDS_SUBSCRIPTIONS.has(push.state)) {
            liveBrokerStore.getState().forgetSubscriptions(push.connectionId);
        }

        if (endsOperations(push)) {
            liveOperationsStore.getState().clear(push.connectionId);
        }

        if (previous === 'open' && FALLEN.has(push.state)) {
            onFallen(push.connectionId);
        }

        const line = lineOfPush(push, previous);
        const resource = openConnectionResource(push.connectionId);

        if (line === undefined || resource === undefined) {
            return;
        }

        activityStore.getState().appendActivity(resource, [line]);
    });
}

function followRecordings(): () => void {
    return asyncBridge.record.onState((push) => {
        connectionsStore
            .getState()
            .setRecording(push.connectionId, { active: push.active, entries: push.entries });
    });
}

function followActivity(): () => void {
    return asyncBridge.ws.onActivity((push) => {
        if (isReleased(push.connectionId)) {
            return;
        }

        // Heard whether or not a tab shows it: the line of subscriptions reads it later.
        liveBrokerStore.getState().hear(push);

        const resource = openConnectionResource(push.connectionId);

        if (resource === undefined) {
            return;
        }

        const transport = transportOf(push.connectionId);
        const named = transport !== undefined && ROWS_NAME_THEIR_EVENT[transport];

        activityStore.getState().appendActivity(
            resource,
            trackOperationFrames(push.connectionId, push.records, push.ended).map((record) =>
                messageEntry(record, push.environmentId, named),
            ),
            push.dropped,
        );
    });
}

/**
 * Wires what main pushes about connections into the stores, and what this app sends through.
 * It lives with the kind — once per window, not per mounted panel — so a tab moved between
 * groups never loses its activity buffer.
 *
 * A socket that falls while its tab is behind another one is told in a notice that leads back to
 * it; with the tab in view the activity already says so, and a second voice would only repeat it.
 */
export function useConnectionPushes(): void {
    const { notify } = useToast();
    const messages = useMessages('connections');
    const scope = useWorkspaceScope();
    const announceFall = useEffectEvent((connectionId: string) => {
        const connection = selectConnections(connectionsStore.getState()).find(
            (each) => each.id === connectionId,
        );

        if (connection === undefined || selectTabShown(shellStore.getState(), connectionId)) {
            return;
        }

        notify({
            action:
                scope === null
                    ? undefined
                    : {
                          label: messages('seeActivity'),
                          onSelect: () => {
                              openConnection(connection, scope);
                          },
                      },
            // The same fall is one notice however many times the socket retries behind it.
            key: `dropped:${connectionId}`,
            title: messages('connectionDroppedTitle', { name: connection.name }),
            tone: 'warning',
        });
    });

    useEffect(() => {
        const stops = [
            followSocketStates(announceFall),
            followRecordings(),
            followActivity(),
            // A composer holds a file of the collection: renaming it is a rename, never a close.
            followComposerEventMoves(),
            followOperationMoves(),
            followSubscriptionEdits(),
            // What this app can send through: the collection writes frames and never learns sockets.
            registerOutboundPort(connectionOutbound()),
        ];

        return () => {
            for (const stop of stops) {
                stop();
            }
        };
    }, []);
}
