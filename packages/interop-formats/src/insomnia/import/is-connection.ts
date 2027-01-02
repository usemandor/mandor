import { isEventStream } from '../document/is-event-stream.js';
import type {
    InsomniaNode,
    InsomniaRequest,
    InsomniaWebSocket,
} from '../document/insomnia-tree.js';

/** Which nodes of a collection enter as connections of the workspace, and not as its requests. */
export type IsConnection = (node: InsomniaNode) => node is InsomniaRequest | InsomniaWebSocket;

/** An app that sends requests keeps an event stream as one of them. */
export function isWebSocket(node: InsomniaNode): node is InsomniaWebSocket {
    return node.kind === 'websocket';
}

/** An app of connections listens to an event stream through one. */
export function isWebSocketOrStream(
    node: InsomniaNode,
): node is InsomniaRequest | InsomniaWebSocket {
    return isWebSocket(node) || isEventStream(node);
}
