import { socketResources, type ImportResource } from '@mandor/interop-core';

import type {
    InsomniaDocument,
    InsomniaFolder,
    InsomniaNode,
    InsomniaRequest,
    InsomniaWebSocket,
} from '../document/insomnia-tree.js';
import { isEventStream } from '../document/is-event-stream.js';
import { eventStreamResourceOf } from './event-stream-connection.js';
import { type IsConnection, isWebSocket } from './is-connection.js';
import { websocketResourceOf } from './websocket-connection.js';

function isFolder(node: InsomniaNode): node is InsomniaFolder {
    return node.kind === 'folder';
}

/** The connections at any depth: one hangs from the workspace, not from a folder. */
function connectionsIn(
    nodes: readonly InsomniaNode[],
    isConnection: IsConnection,
): (InsomniaRequest | InsomniaWebSocket)[] {
    const inside = nodes
        .filter(isFolder)
        .flatMap((folder) => connectionsIn(folder.children, isConnection));

    return [...nodes.filter(isConnection), ...inside];
}

function connectionResourceOf(
    node: InsomniaRequest | InsomniaWebSocket,
    sourceId: string,
    route: string,
): ImportResource {
    // The only requests among the connections are the event streams.
    return isEventStream(node)
        ? eventStreamResourceOf(node, sourceId, route)
        : websocketResourceOf(node, sourceId, route);
}

/**
 * One connection per node of every collection of the import that is one. Connections share one
 * directory, so one id each, across the collections: two of the same name stay two.
 */
export function connectionResourcesOf(
    documents: readonly InsomniaDocument[],
    isConnection: IsConnection = isWebSocket,
): ImportResource[] {
    return socketResources(
        documents.map(({ sourceId, children }) => ({
            sourceId,
            sockets: connectionsIn(children, isConnection),
        })),
        connectionResourceOf,
    );
}
