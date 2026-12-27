import {
    type CollectionItem,
    type ConnectionTransport,
    eventOfMessage,
    type GraphqlBlock,
    MESSAGE_ITEM_KIND,
    type MessagePayloadType,
    OPERATION_ITEM_KIND,
    parseCollectionItem,
    parseMessageItem,
    parseOperationItem,
    parseSocketIoMessageItem,
    SOCKETIO_MESSAGE_ITEM_KIND,
} from '@mandor/schema';
import { fileExists, isFolder, itemFile, readHashed } from '@mandor/store-fs';

import type { FoundWorkspace } from '../../repos/repo-workspaces.js';
import { nodePlaceOf } from '../node-place.js';

/** A saved message as it goes over a socket: its text, and what a Socket.IO adds to it. */
export type SavedFrame = {
    payload: string;
    payloadType: MessagePayloadType;
    schema: string;
    event?: string;
    expectAck?: boolean;
};

type Content = { frame: SavedFrame } | { operation: GraphqlBlock };

/** One saved item a test sends, read before anything is dialed. */
export type PlannedSend = { id: string; name: string; path: string } & Content;

type Sendable = { kind: string; noun: string; content: (item: CollectionItem) => Content };

/** What each transport sends, and how the file of one is read. */
const SENDABLE: Record<ConnectionTransport, Sendable> = {
    websocket: {
        kind: MESSAGE_ITEM_KIND,
        noun: 'messages (create_message)',
        content: (item) => {
            const { payload, payloadType, schema = '' } = parseMessageItem(item);

            return { frame: { payload, payloadType, schema } };
        },
    },
    socketio: {
        kind: SOCKETIO_MESSAGE_ITEM_KIND,
        noun: 'Socket.IO messages (create_socketio_message)',
        content: (item) => {
            const message = parseSocketIoMessageItem(item);
            const { payload, payloadType, schema = '', expectAck } = message;

            return {
                frame: {
                    payload,
                    payloadType,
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

async function plannedSend({ found, transport }: SendsOf, id: string): Promise<PlannedSend> {
    const { root } = found.repo;
    const workspaceId = found.workspace.id;

    if (!id.startsWith(`${workspaceId}/`)) {
        throw new Error(
            `"${id}" is not saved in the workspace of this connection, "${found.workspace.name}": send ids that list_items gives there.`,
        );
    }

    const { path } = nodePlaceOf([found], id);
    const file = itemFile(root, workspaceId, path);

    if ((await isFolder(root, workspaceId, path)) || !(await fileExists(file))) {
        throw new Error(`No saved item has the id "${id}". list_items gives the ids there are.`);
    }

    const { value } = await readHashed(file, parseCollectionItem);
    const sendable = SENDABLE[transport];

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
