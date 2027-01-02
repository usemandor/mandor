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

import { afterOpening } from './opening-slot.js';
import { socketAttempt } from './socket-attempt.js';
import type { SocketManager } from './socket-manager.js';
import { socketRequestOf } from './socket-request.js';
import type { SubscriptionNames } from './subscription-names.js';

export type SubscriptionDeps = {
    manager: SocketManager;
    opened: Map<string, OpenedSocket>;
    /** The open in flight of each connection, which has no socket to ask anything of yet. */
    opening: ReadonlyMap<string, AbortController>;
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

/**
 * Asks something of the socket of a connection. While its open is on the way there is none yet:
 * the ask waits for it. A connection with no socket has nothing to be asked, and that is no
 * failure: its next open asks for whatever is switched on.
 */
function onSocket(
    deps: SubscriptionDeps,
    connectionId: string,
    ask: (socket: OpenedSocket) => Promise<Result<Empty>>,
): Promise<Result<Empty>> {
    const later = afterOpening(deps.opening, connectionId, () => onSocket(deps, connectionId, ask));

    if (later !== undefined) {
        return later;
    }

    const socket = deps.opened.get(connectionId);

    return socket === undefined ? Promise.resolve(success({})) : ask(socket);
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

    return onSocket(deps, id, (socket) =>
        socketAttempt('ws-send-failed', async () => {
            const subscription = await resolveWsSubscription(
                place,
                data,
                socket,
                deps.scriptVariables,
            );
            const ask = { connectionId: id, ...subscription };
            const stale = deps.names.asked(id, subscription, data.subscription);

            if (stale !== undefined) {
                await ended(deps, { connectionId: id, destination: stale });
            }

            await changed(
                () => deps.manager.subscribe(ask),
                () => {
                    deps.manager.rememberSubscription({ ...ask, subscription });
                },
            );
        }),
    );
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

    return onSocket(deps, connectionId, () => {
        const filter = deps.names.dropped(connectionId, destination);

        if (filter === undefined) {
            return Promise.resolve(success({}));
        }

        return socketAttempt('ws-send-failed', () =>
            ended(deps, { connectionId, destination: filter }),
        );
    });
}
