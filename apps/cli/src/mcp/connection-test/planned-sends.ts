import {
    type BinaryEncoding,
    type CollectionItem,
    type ConnectionTransport,
    eventOfMessage,
    type GraphqlBlock,
    GRPC_MESSAGE_ITEM_KIND,
    MESSAGE_ITEM_KIND,
    MQTT_MESSAGE_ITEM_KIND,
    type MessagePayloadType,
    OPERATION_ITEM_KIND,
    parseCollectionItem,
    parseGrpcMessageItem,
    parseMessageItem,
    parseMqttMessageItem,
    parseOperationItem,
    parseSocketIoMessageItem,
    parseStompMessageItem,
    SOCKETIO_MESSAGE_ITEM_KIND,
    STOMP_MESSAGE_ITEM_KIND,
    stompDeliveryOf,
} from '@mandor/schema';
import type { WsSendRequest } from '@mandor/ipc';
import { fileExists, isFolder, itemFile, readHashed } from '@mandor/store-fs';

import type { FoundWorkspace } from '../../repos/repo-workspaces.js';
import { writtenNodePlace } from '../node-place.js';

/** A saved message as it goes over a socket: its text, and what its transport adds to it. */
export type SavedFrame = {
    payload: string;
    payloadType: MessagePayloadType;
    binaryEncoding?: BinaryEncoding | undefined;
    schema: string;
    event?: string;
    expectAck?: boolean;
    /** Of a publish: how its broker is to deliver it. */
    delivery?: WsSendRequest['delivery'];
};

/** A saved gRPC message: the method it is for and what is written to its call. */
export type SavedCall = { method: string; payload: string; schema: string };

type Content = { frame: SavedFrame } | { operation: GraphqlBlock } | { call: SavedCall };

/** One saved item a test sends, read before anything is dialed. */
export type PlannedSend = { id: string; name: string; path: string } & Content;

type Sendable = { kind: string; noun: string; content: (item: CollectionItem) => Content };

/** What each transport sends, and how the file of one is read; one that only listens, nothing. */
const SENDABLE: Record<ConnectionTransport, Sendable | undefined> = {
    sse: undefined,
    grpc: {
        kind: GRPC_MESSAGE_ITEM_KIND,
        noun: 'gRPC messages (create_grpc_message)',
        content: (item) => {
            const { method = '', payload, schema = '' } = parseGrpcMessageItem(item);

            return { call: { method, payload, schema } };
        },
    },
    mqtt: {
        kind: MQTT_MESSAGE_ITEM_KIND,
        noun: 'MQTT messages (create_mqtt_message)',
        content: (item) => {
            const message = parseMqttMessageItem(item);
            const { payload, payloadType, binaryEncoding, schema = '', topic = '' } = message;
            const { qos = 0, retain = false, properties } = message;
            const delivery = { qos, retain, ...(properties === undefined ? {} : { properties }) };

            return {
                frame: { payload, payloadType, binaryEncoding, schema, event: topic, delivery },
            };
        },
    },
    stomp: {
        kind: STOMP_MESSAGE_ITEM_KIND,
        noun: 'STOMP messages (create_stomp_message)',
        content: (item) => {
            const message = parseStompMessageItem(item);
            const { payload, payloadType, binaryEncoding, schema = '' } = message;
            const event = message.destination ?? '';
            const delivery = stompDeliveryOf(message);

            return { frame: { payload, payloadType, binaryEncoding, schema, event, delivery } };
        },
    },
    websocket: {
        kind: MESSAGE_ITEM_KIND,
        noun: 'messages (create_message)',
        content: (item) => {
            const { payload, payloadType, binaryEncoding, schema = '' } = parseMessageItem(item);

            return { frame: { payload, payloadType, binaryEncoding, schema } };
        },
    },
    socketio: {
        kind: SOCKETIO_MESSAGE_ITEM_KIND,
        noun: 'Socket.IO messages (create_socketio_message)',
        content: (item) => {
            const message = parseSocketIoMessageItem(item);
            const { payload, payloadType, binaryEncoding, schema = '', expectAck } = message;

            return {
                frame: {
                    payload,
                    payloadType,
                    binaryEncoding,
                    schema,
                    event: eventOfMessage(message),
                    expectAck: expectAck?.enabled === true,
                },
            };
        },
    },
    graphql: {
        kind: OPERATION_ITEM_KIND,
        noun: 'GraphQL operations (create_graphql_operation)',
        content: (item) => ({ operation: parseOperationItem(item).graphql }),
    },
};

/** A workspace, and the transport of the connection of it that is tested. */
export type SendsOf = { found: FoundWorkspace; transport: ConnectionTransport };

async function plannedSend({ found, transport }: SendsOf, written: string): Promise<PlannedSend> {
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const inside = [workspaceId, found.workspace.name].some((head) =>
        written.startsWith(`${head}/`),
    );

    if (!inside) {
        throw new Error(
            `"${written}" is not saved in the workspace of this connection, "${found.workspace.name}": send ids that list_items gives there.`,
        );
    }

    const { path, id } = await writtenNodePlace([found], written);
    const file = itemFile(root, workspaceId, path);

    if ((await isFolder(root, workspaceId, path)) || !(await fileExists(file))) {
        throw new Error(`No saved item has the id "${id}". list_items gives the ids there are.`);
    }

    const { value } = await readHashed(file, parseCollectionItem);
    const sendable = SENDABLE[transport];

    if (sendable === undefined) {
        throw new Error(
            `A ${transport} connection only receives: drop "send" and use "waitFor" to wait for its events.`,
        );
    }

    if (value.kind !== sendable.kind) {
        throw new Error(
            `"${id}" is a ${value.kind}, and a ${transport} connection sends ${sendable.noun}.`,
        );
    }

    return { id, name: value.name, path, ...sendable.content(value) };
}

/** The saved items a test sends, all read and checked first, so nothing half sends. */
export async function plannedSends(of: SendsOf, ids: readonly string[]): Promise<PlannedSend[]> {
    const planned: PlannedSend[] = [];

    for (const id of ids) {
        planned.push(await plannedSend(of, id));
    }

    return planned;
}
