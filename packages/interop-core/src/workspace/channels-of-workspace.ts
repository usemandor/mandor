import {
    type CollectionItem,
    eventOfMessage,
    isSentOverHttp,
    MQTT_MESSAGE_ITEM_KIND,
    SOCKETIO_MESSAGE_ITEM_KIND,
    STOMP_MESSAGE_ITEM_KIND,
} from '@mandor/schema';

import { firstNameThat } from '../import/named-apart.js';
import type { InteropChannel, InteropOperation } from '../ir/interop-document.js';

/**
 * The channels of the document are the addresses the items speak, not the folders that group
 * them: a folder holds events of one domain, and each of them answers to its own address on
 * the wire. What the item does not address, it names itself.
 */
export function channelsOf(items: readonly CollectionItem[]): InteropChannel[] {
    const channels: InteropChannel[] = [];
    const seen = new Set<string>();

    for (const item of items) {
        if (isSentOverHttp(item.kind)) {
            continue;
        }

        const name = channelNameOf(item);

        if (seen.has(name)) {
            continue;
        }

        seen.add(name);
        channels.push(channelOf(name, [item]));
    }

    return channels;
}

/** One channel per distinct route the request operations name, with nothing to say on it. */
export function requestChannelsOf(operations: readonly InteropOperation[]): InteropChannel[] {
    const channels: InteropChannel[] = [];
    const seen = new Set<string>();

    for (const operation of operations) {
        if (operation.http === undefined || seen.has(operation.channel)) {
            continue;
        }

        seen.add(operation.channel);
        channels.push(channelOf(operation.channel, []));
    }

    return channels;
}

function channelOf(name: string, items: readonly CollectionItem[]): InteropChannel {
    return {
        name,
        address: items.map(addressOf).find((address) => address !== undefined) ?? name,
        extras: {},
    };
}

/** Where a kind of item says its address, for those that do not say it as their channel. */
const ADDRESS_OF: ReadonlyMap<string, (item: CollectionItem) => unknown> = new Map([
    [MQTT_MESSAGE_ITEM_KIND, topicOfItem],
    [SOCKETIO_MESSAGE_ITEM_KIND, eventOfItem],
    [STOMP_MESSAGE_ITEM_KIND, destinationOfItem],
]);

function topicOfItem({ body }: CollectionItem): unknown {
    return body['topic'];
}

function destinationOfItem({ body }: CollectionItem): unknown {
    return body['destination'];
}

function eventOfItem({ name, body }: CollectionItem): string {
    const event = typeof body['event'] === 'string' ? body['event'] : undefined;

    return eventOfMessage({ name, event });
}

/** The wire address of a grouping is what its first item names. */
function addressOf(item: CollectionItem): string | undefined {
    const address = ADDRESS_OF.get(item.kind)?.(item) ?? item.body['channel'];

    return typeof address === 'string' && address !== '' ? address : undefined;
}

/**
 * The name an item answers to: its address on the wire, or its own name when it has none, as a
 * document can hold it.
 */
export function channelNameOf(item: CollectionItem): string {
    return firstNameThat(addressOf(item) ?? item.name);
}
