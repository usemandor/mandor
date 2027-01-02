import type { InteropDocument, InteropOperation } from '@mandor/interop-core';
import {
    MESSAGE_ITEM_KIND,
    MQTT_MESSAGE_ITEM_KIND,
    SOCKETIO_MESSAGE_ITEM_KIND,
    STOMP_MESSAGE_ITEM_KIND,
} from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    addressFieldsOf,
    namedChannelOf,
    sentAddressOf,
} from '../../../src/asyncapi/import/address-fields.js';

const DOCUMENT: InteropDocument = {
    name: 'orders',
    sourceId: 'orders',
    servers: [],
    security: {},
    channels: [{ name: 'placed', address: 'orders/placed', extras: {} }],
    operations: [],
    defaultSecurity: [],
    payloadSchemas: {},
    notes: [],
    extras: {},
};

function operation(how: Partial<InteropOperation> = {}): InteropOperation {
    return {
        name: 'place',
        channel: 'placed',
        direction: 'outgoing',
        security: [],
        extras: {},
        ...how,
    };
}

function fields(itemKind: Parameters<typeof addressFieldsOf>[2]['itemKind'], how = operation()) {
    return addressFieldsOf(how, DOCUMENT, { itemKind, name: how.name });
}

describe('where the message of an imported operation goes', () => {
    it('takes the event it says, else the address of its channel, else the name it points at', () => {
        expect(sentAddressOf(operation({ event: 'order' }), DOCUMENT)).toBe('order');
        expect(sentAddressOf(operation(), DOCUMENT)).toBe('orders/placed');
        expect(sentAddressOf(operation({ channel: 'gone' }), DOCUMENT)).toBe('gone');
        expect(namedChannelOf(DOCUMENT, 'gone')).toBeUndefined();
    });

    it('writes it as the channel of a WebSocket message', () => {
        expect(fields(MESSAGE_ITEM_KIND)).toEqual({ channel: 'orders/placed' });
    });

    it('writes it as the topic of an MQTT message, with how that is published', () => {
        const published = operation({ mqtt: { qos: 2, retain: true } });

        expect(fields(MQTT_MESSAGE_ITEM_KIND, published)).toEqual({
            topic: 'orders/placed',
            qos: 2,
            retain: true,
        });
    });

    it('writes no topic for an MQTT message nobody gave one', () => {
        const topicless = operation({ mqtt: { isTopicless: true, qos: 1 } });

        expect(fields(MQTT_MESSAGE_ITEM_KIND, topicless)).toEqual({ qos: 1 });
    });

    it('writes it as the destination of a STOMP message, unless nobody gave one', () => {
        const sent = operation({ stomp: { receipt: true } });
        const destinationless = operation({ stomp: { isDestinationless: true } });

        expect(fields(STOMP_MESSAGE_ITEM_KIND, sent)).toEqual({
            destination: 'orders/placed',
            receipt: true,
        });
        expect(fields(STOMP_MESSAGE_ITEM_KIND, destinationless)).toEqual({});
    });

    it('writes the event of a Socket.IO message only when its name does not already say it', () => {
        expect(fields(SOCKETIO_MESSAGE_ITEM_KIND, operation({ event: 'order' }))).toEqual({
            event: 'order',
        });
        expect(fields(SOCKETIO_MESSAGE_ITEM_KIND, operation({ event: 'place' }))).toEqual({});
    });
});
