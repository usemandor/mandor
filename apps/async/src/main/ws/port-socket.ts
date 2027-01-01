import {
    type DialNetwork,
    networkFieldsOf,
    NO_RECONNECT,
    type OpenedSocket,
    type SocketOpenRequest,
} from '@mandor/runner';

import type { SocketManager } from './socket-manager.js';
import type { SubscriptionNames } from './subscription-names.js';

/** Where a socket goes once its open is resolved: the port that carries it and the slot it holds. */
type PortDeps = {
    manager: SocketManager;
    opened: Map<string, OpenedSocket>;
    names: SubscriptionNames;
};

/** The socket of an open that is resolved, with what it takes to dial it. */
export type PortedOpen = {
    entry: OpenedSocket;
    request: SocketOpenRequest;
    network: DialNetwork;
    /** A script ran before the open: the socket does not retry on its own. */
    ran: boolean;
};

/**
 * Takes the slot of the connection and hands the socket to the port. From the moment the slot is
 * taken the port tells every state of the socket, so `run.ported` is set before the port is asked.
 */
export async function portSocket(
    deps: PortDeps,
    { entry, request, network, ran }: PortedOpen,
    run: { ported: boolean },
): Promise<void> {
    const id = request.connectionId;

    deps.opened.set(id, entry);
    deps.names.opened(id, request.subscriptions);
    run.ported = true;

    try {
        await deps.manager.open({
            ...request,
            ...(ran ? { reconnect: NO_RECONNECT } : {}),
            ...networkFieldsOf(network),
        });
    } catch (error) {
        // Another open may hold the slot by now: only this open's entry leaves with it.
        if (deps.opened.get(id) === entry) {
            deps.opened.delete(id);
        }

        throw error;
    }
}
