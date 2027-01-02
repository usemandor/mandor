import type { IconName } from '@mandor/icons';
import type { OutlineKind, OutlineLoss, OutlineNode } from '@mandor/interop-core';
import type { ConnectionTransport } from '@mandor/schema';

import type { ChoiceNode } from '../../choice/lib/choice-state.js';

/** The glyph each kind of node wears; an item wears the one of its kind. */
const KIND_ICONS: Record<OutlineKind, IconName> = {
    collection: 'collection',
    connection: 'transport-websocket',
    doc: 'doc',
    docFolder: 'folder',
    environment: 'environment',
    eventStream: 'transport-sse',
    folder: 'folder',
    graphql: 'graphql',
    grpc: 'transport-grpc',
    grpcConnection: 'transport-grpc',
    grpcMessage: 'transport-grpc',
    message: 'transport-websocket',
    mqtt: 'transport-mqtt',
    mqttMessage: 'transport-mqtt',
    operation: 'graphql',
    other: 'file',
    request: 'http',
    settings: 'braces',
    socketio: 'transport-socketio',
    socketioMessage: 'transport-socketio',
    stomp: 'transport-stomp',
    stompMessage: 'transport-stomp',
};

/** The transport of the kinds that have one: a connection and the messages it sends. */
const KIND_TRANSPORTS: Partial<Record<OutlineKind, ConnectionTransport>> = {
    connection: 'websocket',
    eventStream: 'sse',
    graphql: 'graphql',
    grpcConnection: 'grpc',
    grpcMessage: 'grpc',
    message: 'websocket',
    mqtt: 'mqtt',
    mqttMessage: 'mqtt',
    operation: 'graphql',
    socketio: 'socketio',
    socketioMessage: 'socketio',
    stomp: 'stomp',
    stompMessage: 'stomp',
};

/**
 * The words the window says for the nodes whose label main cannot: a node of a kind named here
 * is called by it, and every other keeps the name it has in the workspace.
 */
export type ExportWords = Readonly<Partial<Record<OutlineKind, string>>>;

/**
 * The outline main sends, as the nodes the choice tree draws, each with what it has to say in
 * words: every loss on its own line.
 */
export function exportChoiceNodes(
    nodes: readonly OutlineNode[],
    words: ExportWords,
    lossWords: (loss: OutlineLoss) => string,
): ChoiceNode[] {
    return nodes.map((node) => ({
        children: exportChoiceNodes(node.children, words, lossWords),
        direction: node.direction,
        icon: KIND_ICONS[node.kind],
        transport: KIND_TRANSPORTS[node.kind],
        id: node.id,
        label: words[node.kind] ?? node.label,
        mark: node.mark,
        note: node.unkept?.map(lossWords).join('\n'),
        reason: node.reason ? lossWords(node.reason) : node.reason,
    }));
}
