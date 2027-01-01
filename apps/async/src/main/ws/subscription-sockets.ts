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

/** Ends a filter at the broker, or has the next line not ask for it. */
async function ended(
    deps: SubscriptionDeps,
    ask: { connectionId: string; destination: string },
): Promise<void> {
    await changed(
        () => deps.manager.unsubscribe(ask),
        () => {
            deps.manager.rememberSubscription(ask);
        },
    );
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

        const stale = deps.names.asked(id, subscription);

        if (stale !== undefined) {
            await ended(deps, { connectionId: id, destination: stale });
        }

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

    const filter = deps.names.dropped(connectionId, destination);

    if (filter === undefined) {
        return success({});
    }

    return socketAttempt('ws-send-failed', () =>
        ended(deps, { connectionId, destination: filter }),
    );
}
