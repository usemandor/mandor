import { createServer } from 'node:http';

import { Server } from '../../../../packages/transport-async/tests/support/socket-servers.mjs';

/** The chat of the agents, under its namespace. */
function agents(namespace) {
    namespace.on('connection', (socket) => {
        socket.emit('presence', { tenant: 'acme', online: 3 });
        socket.on('message', (_message, acknowledge) => {
            acknowledge?.({ stored: true, id: 'msg_42' });
            socket.emit('message', { from: 'support', text: 'Got it' });
        });
    });
}

/** The orders of the landing page, under the main namespace. */
function liveOrders(namespace) {
    namespace.on('connection', (socket) => {
        socket.emit('order:status', { id: 'o_8810', status: 'delivered', by: 'carrier' });
        socket.on('order:update', ({ id, status }, acknowledge) => {
            acknowledge?.({ ok: true, id, status });
            socket.emit('order:status', { id, status, by: 'warehouse' });
        });
    });
}

/** The Socket.IO server of the pictures of Realtime. */
export function agentsServer() {
    const server = createServer();
    const io = new Server(server);

    agents(io.of('/agents'));
    liveOrders(io.of('/'));

    return server;
}
