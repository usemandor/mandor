import {
    wholeFile,
    workspaceToIr,
    type FormatFile,
    type WorkspaceData,
} from '@mandor/interop-core';
import type { ConnectionTransport } from '@mandor/schema';

import { irToDocument } from './interop-to-document.js';

/**
 * The transports a server of the format can say. It has none for GraphQL, gRPC nor Server-Sent
 * Events: written as one, the connection would be read as a WebSocket.
 */
const SPOKEN: Record<ConnectionTransport, boolean> = {
    graphql: false,
    grpc: false,
    mqtt: true,
    socketio: true,
    sse: false,
    stomp: true,
    websocket: true,
};

/**
 * The workspace as the one AsyncAPI document it describes, in a file named after it.
 */
export function documentsOf(data: WorkspaceData): FormatFile[] {
    const connections = data.connections.filter(({ transport }) => SPOKEN[transport]);

    return wholeFile(data, '.yaml', irToDocument(workspaceToIr({ ...data, connections })));
}
