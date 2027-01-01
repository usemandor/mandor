import {
    type CollectionItem,
    type CollectionItemFields,
    ownEventOf,
    parseCollectionItem,
    parseMessageItem,
    parseMqttMessageItem,
    parseSocketIoMessageItem,
} from '@mandor/schema';

import { composedKindNamed, type MessageKind } from '../composer/composed-kind.js';
import {
    type ComposerEvent,
    composerEventsStore,
    mqttComposerStore,
    socketIoComposerStore,
} from './composer-events-store.js';

/** What a file puts in a composer, the name and the address of the file apart. */
type Held = Omit<ComposerEvent, 'dirty' | 'eventName' | 'eventResource'>;

/** What the composer of one kind of message does its own way. */
type EventKind = {
    /** The keys its file takes from the composer beside the payload and the schema. */
    address: (event: ComposerEvent, name: string) => Record<string, unknown>;
    /** What the composer takes from the file; throws when the file is not such a message. */
    read: (item: CollectionItem) => Held;
    store: typeof composerEventsStore;
};

export const NO_WAIT = { enabled: false, timeoutMs: 10_000 };

function readMessage(item: CollectionItem): Held {
    const message = parseMessageItem(item);

    return {
        binaryEncoding: message.binaryEncoding,
        event: '',
        payload: message.payload,
        payloadType: message.payloadType,
        schema: message.schema ?? '',
    };
}

function readSocketIoMessage(item: CollectionItem): Held {
    const message = parseSocketIoMessageItem(item);

    return {
        binaryEncoding: message.binaryEncoding,
        event: ownEventOf(message) ?? '',
        expectAck: message.expectAck,
        payload: message.payload,
        payloadType: message.payloadType,
        schema: message.schema ?? '',
    };
}

function socketIoAddress(event: ComposerEvent, name: string): Record<string, unknown> {
    return {
        event: ownEventOf({ name, event: event.event }),
        ...(event.expectAck === undefined ? {} : { expectAck: event.expectAck }),
    };
}

function readMqttMessage(item: CollectionItem): Held {
    const message = parseMqttMessageItem(item);
    const { qos, retain, properties } = message;

    return {
        binaryEncoding: message.binaryEncoding,
        event: message.topic ?? '',
        payload: message.payload,
        payloadType: message.payloadType,
        publish: { qos, retain, properties },
        schema: message.schema ?? '',
    };
}

/** What says nothing is left out of the file, as the message itself writes it. */
function mqttAddress({ event, publish }: ComposerEvent): Record<string, unknown> {
    return {
        properties: publish?.properties,
        qos: publish?.qos === 0 ? undefined : publish?.qos,
        retain: publish?.retain === true ? true : undefined,
        topic: event.trim() === '' ? undefined : event,
    };
}

/** A WebSocket message composes no address: its channel is left as the file has it. */
export const EVENT_KINDS: Readonly<Record<MessageKind, EventKind>> = {
    message: {
        address: () => ({}),
        read: readMessage,
        store: composerEventsStore,
    },
    socketio: {
        address: socketIoAddress,
        read: readSocketIoMessage,
        store: socketIoComposerStore,
    },
    mqtt: {
        address: mqttAddress,
        read: readMqttMessage,
        store: mqttComposerStore,
    },
};

/** What the composer of a kind takes from the fields of a file; nothing when it is no such item. */
export function heldOf(kind: MessageKind, fields: CollectionItemFields): Held | null {
    try {
        const item = parseCollectionItem(fields);

        // The schemas fill what is missing, so a file of another kind would read as an empty one.
        return composedKindNamed(item.kind) === kind ? EVENT_KINDS[kind].read(item) : null;
    } catch {
        return null;
    }
}
