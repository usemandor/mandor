import {
    failure,
    success,
    wsSubscribeRequestSchema,
    wsUnsubscribeRequestSchema,
    type Empty,
    type Result,
} from '@mandor/ipc';
import {
    type OpenedSocket,
    type ReadSecretValue,
    resolveWsSubscription,
    type SetByScripts,
} from '@mandor/runner';
import {
    SubscriptionError,
    type SubscriptionFailure,
    WsClientError,
} from '@mandor/transport-async';

import { socketAttempt } from './socket-attempt.js';
import type { SocketManager } from './socket-manager.js';
import { socketRequestOf } from './socket-request.js';
import type { SubscriptionNames } from './subscription-names.js';

export type SubscriptionDeps = {
    manager: SocketManager;
    opened: Map<string, OpenedSocket>;
    names: SubscriptionNames;
    readSecret: ReadSecretValue;
    /** What scripts set. Absent: no script runs. */
    scriptVariables?: SetByScripts | undefined;
};

/** The failures the timeline already tells, with the subscription and what became of it. */
const TOLD: Record<SubscriptionFailure, boolean> = {
    refused: true,
    'connection-lost': true,
    timeout: true,
    invalid: false,
    unsupported: false,
};

/**
 * Asks the port for one change of the subscriptions. A line that is away is owed it instead, and
 * what the broker answers is on the timeline.
 */
async function changed(ask: () => Promise<unknown>, owe: () => void): Promise<void> {
    try {
        await ask();
    } catch (error) {
        if (error instanceof WsClientError) {
            owe();

            return;
        }

        if (!(error instanceof SubscriptionError && TOLD[error.reason])) {
            throw error;
        }
    }
}

/** Asks the broker of an open connection for a filter, resolved against what it opened with. */
export async function subscribeOverSocket(
    deps: SubscriptionDeps,
    raw: unknown,
): Promise<Result<Empty>> {
    const request = socketRequestOf(wsSubscribeRequestSchema, raw, deps.readSecret);

    if (!request.ok) {
        return request;
    }

    const { data, place } = request.value;
    const id = data.connectionId;
    const socket = deps.opened.get(id);

    if (socket === undefined) {
        return failure('ws-send-failed', 'the socket is not open');
    }

    return socketAttempt('ws-send-failed', async () => {
        const subscription = await resolveWsSubscription(place, data, socket, deps.scriptVariables);
        const ask = { connectionId: id, ...subscription };

        deps.names.asked(id, subscription);
        await changed(
            () => deps.manager.subscribe(ask),
            () => {
                deps.manager.rememberSubscription({ ...ask, subscription });
            },
        );
    });
}

/** Ends a subscription. A socket that is not open has none, so there is nothing to end. */
export async function unsubscribeOverSocket(
    deps: SubscriptionDeps,
    raw: unknown,
): Promise<Result<Empty>> {
    const request = wsUnsubscribeRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    const { connectionId, destination } = request.data;

    if (!deps.opened.has(connectionId)) {
        return success({});
    }

    const ask = { connectionId, destination: deps.names.filterOf(connectionId, destination) };

    return socketAttempt('ws-send-failed', () =>
        changed(
            () => deps.manager.unsubscribe(ask),
            () => {
                deps.manager.rememberSubscription(ask);
            },
        ),
    );
}
