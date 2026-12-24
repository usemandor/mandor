import {
    type CollectionItem,
    type Connection,
    type ConnectionTransport,
    MESSAGE_ITEM_KIND,
    SOCKETIO_MESSAGE_ITEM_KIND,
} from '@mandor/schema';

import type { InteropChannel, InteropOperation } from '../ir/interop-document.js';
import { channelNameOf, channelsOf, requestChannelsOf } from './channels-of-workspace.js';

/** The transport that sends each kind of message a channel can carry. */
const SENT_BY: ReadonlyMap<string, ConnectionTransport> = new Map([
    [MESSAGE_ITEM_KIND, 'websocket'],
    [SOCKETIO_MESSAGE_ITEM_KIND, 'socketio'],
]);

/**
 * The channels of the document: those the messages speak, and one per route of the requests. A
 * workspace connected both with Socket.IO and without it says the servers of each channel of a
 * message: a document that says none offers every channel on all of them, and reading it back
 * could not tell which kind of message each channel carried.
 */
export function documentChannelsOf(
    items: readonly CollectionItem[],
    connections: readonly Connection[],
    operations: readonly InteropOperation[],
): InteropChannel[] {
    return [
        ...withServers(channelsOf(items), items, connections),
        ...requestChannelsOf(operations),
    ];
}

function withServers(
    channels: InteropChannel[],
    items: readonly CollectionItem[],
    connections: readonly Connection[],
): InteropChannel[] {
    const socketio = connections.filter(({ transport }) => transport === 'socketio');

    if (socketio.length === 0 || socketio.length === connections.length) {
        return channels;
    }

    return channels.map((channel) => {
        const first = items.find((item) => channelNameOf(item) === channel.name);
        const transport = first === undefined ? undefined : SENT_BY.get(first.kind);
        const servers = connections.filter((each) => each.transport === transport);

        return servers.length === 0
            ? channel
            : { ...channel, servers: servers.map(({ name }) => name) };
    });
}
