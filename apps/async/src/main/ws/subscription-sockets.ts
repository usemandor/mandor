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
    type SocketSubscription,
} from '@mandor/runner';
import type { SubscriptionEntry } from '@mandor/schema';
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
import type { Turns } from './turns.js';

export type SubscriptionDeps = {
    manager: SocketManager;
    opened: Map<string, OpenedSocket>;
    /** The open in flight of each connection, which has no socket to ask anything of yet. */
    opening: ReadonlyMap<string, AbortController>;
    names: SubscriptionNames;
    /** What is asked of each connection, in the order it was asked. */
    turns: Turns;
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

/** One line switched on, and what it resolves to now. */
type SwitchedOn = { line: SubscriptionEntry; subscription: SocketSubscription };

/** Asks the port for what a line resolves to, and ends what it held before if nothing else does. */
async function asked(
    deps: SubscriptionDeps,
    connectionId: string,
    { line, subscription }: SwitchedOn,
): Promise<void> {
    const ask = { connectionId, ...subscription };
    const stale = deps.names.asked(connectionId, subscription, line);

    await Promise.all([
        stale === undefined ? undefined : ended(deps, { connectionId, destination: stale }),
        changed(
            () => deps.manager.subscribe(ask),
            () => {
                deps.manager.rememberSubscription({ ...ask, subscription });
            },
        ),
    ]);
}

/** What the port was asked, already on its way, and what it comes to. */
type Asked = { settled: Promise<unknown> };

/**
 * Asks the port once everything asked of the connection before has been asked too: resolving a
 * filter takes a moment, and the end of one never gets ahead of it. Only the asking takes the
 * turn, so a broker that does not answer one holds back none of the others.
 */
async function inTurn(
    deps: SubscriptionDeps,
    connectionId: string,
    ask: () => Promise<Asked>,
): Promise<void> {
    const { settled } = await deps.turns.next(connectionId, ask);

    await settled;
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
        socketAttempt('ws-send-failed', () =>
            inTurn(deps, id, async () => {
                const line = data.subscription;
                const subscription = await resolveWsSubscription(
                    place,
                    data,
                    socket,
                    deps.scriptVariables,
                );

                return { settled: asked(deps, id, { line, subscription }) };
            }),
        ),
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

    return onSocket(deps, connectionId, () =>
        socketAttempt('ws-send-failed', () =>
            inTurn(deps, connectionId, () => {
                const filter = deps.names.dropped(connectionId, destination);
                const settled =
                    filter === undefined
                        ? Promise.resolve()
                        : ended(deps, { connectionId, destination: filter });

                return Promise.resolve({ settled });
            }),
        ),
    );
}
