import { createServer } from 'node:http';

import { getOperationAST, parse } from 'graphql';

import { WebSocketServer } from '../../../../packages/transport-async/tests/support/socket-servers.mjs';
import { answer } from './graphql-api.mjs';

/** The change the subscription tells of. */
const CHANGE = { data: { ticketChanged: { id: 'tk_1', status: 'resolved' } } };

function send(socket, message) {
    socket.send(JSON.stringify(message));
}

async function subscribe(socket, { id, payload }) {
    const operation = getOperationAST(parse(payload.query), payload.operationName);

    if (operation.operation === 'subscription') {
        send(socket, { id, type: 'next', payload: CHANGE });

        return;
    }

    send(socket, { id, type: 'next', payload: await answer(payload) });
    send(socket, { id, type: 'complete' });
}

/** What each message of the protocol `graphql-transport-ws` is answered with. */
const ANSWERS = {
    connection_init: (socket) => send(socket, { type: 'connection_ack' }),
    ping: (socket) => send(socket, { type: 'pong' }),
    subscribe,
};

/** A GraphQL server over WebSocket, written by hand: the protocol is three messages. */
export function subscriptionsServer() {
    const server = createServer();
    const sockets = new WebSocketServer({
        server,
        handleProtocols: () => 'graphql-transport-ws',
    });

    sockets.on('connection', (socket) => {
        socket.on('message', (data) => {
            const message = JSON.parse(String(data));

            void ANSWERS[message.type]?.(socket, message);
        });
    });

    return server;
}
