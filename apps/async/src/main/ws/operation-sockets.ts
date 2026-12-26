import {
    failure,
    success,
    wsOperationStartRequestSchema,
    wsOperationStopRequestSchema,
    type Empty,
    type Result,
} from '@mandor/ipc';
import type { ReadSecretValue } from '@mandor/runner';

import type { OpenedSocket } from './port-socket.js';
import { socketAttempt } from './socket-attempt.js';
import { socketRequestOf } from './socket-request.js';
import type { SocketManager } from './socket-manager.js';
import type { SetByScripts } from './socket-scope.js';

/** What one operation needs: the port, how a kept value is asked for, and what each socket opened with. */
export type OperationDeps = {
    manager: SocketManager;
    opened: Map<string, OpenedSocket>;
    readSecret: ReadSecretValue;
    /** What scripts set. Absent: no script runs. */
    scriptVariables?: SetByScripts | undefined;
};

/**
 * The operations still being prepared, by their id. The window lists one as alive as soon as it
 * asks for it, so its stop may arrive before there is anything on the socket to end.
 */
const preparing = new Set<string>();

/**
 * Starts the operation a window asked for on the socket of its connection. It resolves against
 * the environment that socket opened with and with the secrets it lives with, like each frame.
 */
export async function startOperationOverSocket(
    deps: OperationDeps,
    raw: unknown,
): Promise<Result<Empty>> {
    const request = socketRequestOf(wsOperationStartRequestSchema, raw, deps.readSecret);

    if (!request.ok) {
        return request;
    }

    const { data, place } = request.value;
    const id = data.connectionId;
    const socket = deps.opened.get(id);

    if (socket === undefined) {
        return failure('ws-send-failed', 'the socket is not open');
    }

    preparing.add(data.operationId);

    const started = await socketAttempt('ws-send-failed', async () => {
        // It carries `graphql`, which loads with the first operation, not with main.
        const { resolveWsOperation } = await import('./resolve-ws-operation.js');
        const operation = await resolveWsOperation(place, data, socket, deps.scriptVariables);

        // An operation resolved for one socket never falls into the one that took its place.
        if (deps.opened.get(id) !== socket) {
            throw new Error('the socket the operation was resolved for is gone');
        }

        // Stopped while it was being prepared: it never starts.
        if (preparing.has(data.operationId)) {
            await deps.manager.startOperation(operation);
        }
    });

    preparing.delete(data.operationId);

    return started;
}

/** Ends an operation. A socket that is not open has none alive, so there is nothing to end. */
export async function stopOperationOverSocket(
    deps: OperationDeps,
    raw: unknown,
): Promise<Result<Empty>> {
    const request = wsOperationStopRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    preparing.delete(request.data.operationId);

    if (!deps.opened.has(request.data.connectionId)) {
        return success({});
    }

    return socketAttempt('ws-send-failed', () => deps.manager.stopOperation(request.data));
}
