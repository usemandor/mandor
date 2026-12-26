import type { CollectionItem, Connection, ConnectionTransport } from '@mandor/schema';

import type { InteropChannel, InteropOperation } from '../ir/interop-document.js';
import { channelNameOf, channelsOf, requestChannelsOf } from './channels-of-workspace.js';
import { transportOfItem } from './transport-of-item.js';

/** A server that carries messages: its name in the document and how it travels. */
type Carrier = Pick<Connection, 'name' | 'transport'>;

/**
 * The channels of the document: those the messages speak, and one per route of the requests. A
 * channel of messages says the servers it is offered on when not every connection of the
 * workspace can carry them.
 */
export function documentChannelsOf(
    items: readonly CollectionItem[],
    connections: readonly Carrier[],
    operations: readonly InteropOperation[],
): InteropChannel[] {
    const transports = transportsByChannel(items);

    return [
        ...channelsOf(items).map((channel) => ({
            ...channel,
            ...serversOf(transports.get(channel.name), connections),
        })),
        ...requestChannelsOf(operations),
    ];
}

/** The transports that send what each channel carries: a WebSocket message and a Socket.IO event may share an address. */
function transportsByChannel(
    items: readonly CollectionItem[],
): Map<string, Set<ConnectionTransport | undefined>> {
    const transports = new Map<string, Set<ConnectionTransport | undefined>>();

    for (const item of items) {
        const name = channelNameOf(item);
        const known = transports.get(name) ?? new Set();

        known.add(transportOfItem(item));
        transports.set(name, known);
    }

    return transports;
}

/** The servers that can carry a channel, by name; none said when all can, or when no one can. */
function serversOf(
    transports: ReadonlySet<ConnectionTransport | undefined> | undefined,
    connections: readonly Carrier[],
): Pick<InteropChannel, 'servers'> {
    const servers = connections.filter(({ transport }) => transports?.has(transport) === true);

    return servers.length === 0 || servers.length === connections.length
        ? {}
        : { servers: servers.map(({ name }) => name) };
}
