import { type InteropServer, isRecord } from '@mandor/interop-core';

const SOCKETIO_PROTOCOLS = new Set(['socket.io', 'socketio']);

/** Whether a server is spoken to with Socket.IO, by its protocol or by the binding that says so. */
export function speaksSocketIo(server: InteropServer): boolean {
    return SOCKETIO_PROTOCOLS.has(server.protocol) || declaresSocketIo(server);
}

function declaresSocketIo(server: InteropServer): boolean {
    const bindings = server.extras['bindings'];

    if (!isRecord(bindings)) {
        return false;
    }

    const ws = bindings['ws'];

    return isRecord(ws) && ws['x-socketio'] === true;
}
