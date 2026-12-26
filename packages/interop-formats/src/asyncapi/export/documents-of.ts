import {
    wholeFile,
    workspaceToIr,
    type FormatFile,
    type WorkspaceData,
} from '@mandor/interop-core';

import { irToDocument } from './interop-to-document.js';

/**
 * The workspace as the one AsyncAPI document it describes, in a file named after it. The format
 * has no server that speaks GraphQL: written as one, the connection would be read as a WebSocket.
 */
export function documentsOf(data: WorkspaceData): FormatFile[] {
    const connections = data.connections.filter(({ transport }) => transport !== 'graphql');

    return wholeFile(data, '.yaml', irToDocument(workspaceToIr({ ...data, connections })));
}
