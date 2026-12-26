import type { AppHandlerContext } from '@mandor/host';
import { failure, wsSendRequestSchema, type Empty, type Result } from '@mandor/ipc';
import type { ReadSecretValue } from '@mandor/runner';

import type { OpenedSocket } from './port-socket.js';
import { resolveWsSend } from './resolve-ws-send.js';
import { socketAttempt } from './socket-attempt.js';
import type { SocketManager } from './socket-manager.js';
import { socketRequestOf } from './socket-request.js';

/** What one send needs: the port, how a kept value is asked for, and what each socket opened with. */
type SendDeps = {
    manager: SocketManager;
    opened: Map<string, OpenedSocket>;
    readSecret: ReadSecretValue;
    scriptVariables: AppHandlerContext['scriptVariables'] | undefined;
};

/** Sends one frame over a socket main holds, resolved against what that socket opened with. */
export async function sendOverSocket(deps: SendDeps, raw: unknown): Promise<Result<Empty>> {
    const request = socketRequestOf(wsSendRequestSchema, raw, deps.readSecret);

    if (!request.ok) {
        return request;
    }

    const { data, place } = request.value;
    // A socket resolves against the environment it was opened with, which is the one the
    // timeline is stamped with, and with the secrets it lives with. A socket main does not hold
    // takes no frame: what the window says is no answer.
    const id = data.connectionId;
    const openedSocket = deps.opened.get(id);

    if (openedSocket === undefined) {
        return failure('ws-send-failed', 'the socket is not open');
    }

    // The transports that speak names refuse an unnamed emission at the border: refusing the
    // request costs less than an empty frame the peer never asked for.
    if (openedSocket.transport === 'socketio' && data.event === undefined) {
        return failure('bad-request', 'a Socket.IO emission names the event it is emitted to');
    }

    return socketAttempt('ws-send-failed', async () => {
        const frame = await resolveWsSend(place, data, openedSocket, deps.scriptVariables);

        // A frame resolved for one socket never falls into the one that took its place meanwhile.
        if (deps.opened.get(id) !== openedSocket) {
            throw new Error('the socket the frame was resolved for is gone');
        }

        await deps.manager.send(frame);
    });
}
