import { createServer } from 'node:http';

import { WebSocketServer } from '../../../../packages/transport-async/tests/support/socket-servers.mjs';

const HELLO = { type: 'hello', server: 'ticket-feed' };

/** The WebSocket feed of tickets: it greets, and tells of the ticket somebody subscribes to. */
export function ticketFeed() {
    const server = createServer();
    const sockets = new WebSocketServer({ server });

    sockets.on('connection', (socket) => {
        socket.send(JSON.stringify(HELLO));
        socket.on('message', (data) => {
            const { ticket } = JSON.parse(String(data));

            socket.send(JSON.stringify({ type: 'ticket.changed', ticket, status: 'resolved' }));
        });
    });

    return server;
}
