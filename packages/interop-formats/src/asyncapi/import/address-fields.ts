import type { InteropChannel, InteropDocument, InteropOperation } from '@mandor/interop-core';
import {
    MQTT_MESSAGE_ITEM_KIND,
    ownEventOf,
    SOCKETIO_MESSAGE_ITEM_KIND,
    STOMP_MESSAGE_ITEM_KIND,
} from '@mandor/schema';

import type { SendableItemKind } from './item-kind-of-operation.js';

/** What each kind of message writes of the address of its channel. */
const ADDRESS_FIELDS: Record<
    SendableItemKind,
    (address: string, name: string, operation: InteropOperation) => Record<string, unknown>
> = {
    message: channelFields,
    [MQTT_MESSAGE_ITEM_KIND]: topicFields,
    [SOCKETIO_MESSAGE_ITEM_KIND]: eventFields,
    [STOMP_MESSAGE_ITEM_KIND]: destinationFields,
};

/** The fields an item of this kind holds of where its message goes. */
export function addressFieldsOf(
    operation: InteropOperation,
    document: InteropDocument,
    { itemKind, name }: { itemKind: SendableItemKind; name: string },
): Record<string, unknown> {
    return ADDRESS_FIELDS[itemKind](sentAddressOf(operation, document), name, operation);
}

/** What the message is sent to: the event it says, or the address of its channel. */
export function sentAddressOf(operation: InteropOperation, document: InteropDocument): string {
    return (
        operation.event ?? namedChannelOf(document, operation.channel)?.address ?? operation.channel
    );
}

export function namedChannelOf(
    document: InteropDocument,
    name: string,
): InteropChannel | undefined {
    return document.channels.find((each) => each.name === name);
}

function channelFields(address: string): Record<string, unknown> {
    return { channel: address };
}

/** The topic, and how the message is published to it. */
function topicFields(
    address: string,
    _name: string,
    { mqtt = {} }: InteropOperation,
): Record<string, unknown> {
    const { isTopicless, ...publish } = mqtt;

    return { ...(isTopicless === true ? {} : { topic: address }), ...publish };
}

/** The destination, and how the message is sent to it. */
function destinationFields(
    address: string,
    _name: string,
    { stomp = {} }: InteropOperation,
): Record<string, unknown> {
    const { isDestinationless, ...send } = stomp;

    return { ...(isDestinationless === true ? {} : { destination: address }), ...send };
}

function eventFields(address: string, name: string): Record<string, unknown> {
    const event = ownEventOf({ name, event: address });

    return event === undefined ? {} : { event };
}
