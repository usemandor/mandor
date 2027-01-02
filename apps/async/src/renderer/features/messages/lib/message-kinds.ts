import {
    type CollectionItem,
    type GrpcMessageItem,
    grpcMessageItemBody,
    INBOUND_ADDRESS,
    type MessageItem,
    messageItemBody,
    type MqttMessageItem,
    mqttMessageItemBody,
    ownEventOf,
    parseGrpcMessageItem,
    parseMessageItem,
    parseMqttMessageItem,
    parseSocketIoMessageItem,
    parseStompMessageItem,
    type SocketIoMessageItem,
    socketIoMessageItemBody,
    type StompMessageItem,
    stompMessageItemBody,
} from '@mandor/schema';

import type { MessageKind } from '../../../composer/composed-kind.js';
import type { HeldMessage } from './held-message.js';

/** What one type of message does its own way. */
type MessageRules = {
    /** What a frame coming in is recognised by. */
    address: (message: HeldMessage) => string | undefined;
    /** Whether an emission of it waits for the server to answer. */
    awaits: (message: HeldMessage) => boolean;
    body: (message: HeldMessage) => Record<string, unknown>;
    /** What the field of the address takes from what is typed in it: blank writes nothing. */
    changed: (value: string) => Partial<HeldMessage>;
    /** What that field says while empty; null stands for the name of the message. */
    empty: 'none' | null;
    label: 'channel' | 'destination' | 'event' | 'method' | 'topic';
    /** The line under the name that says the address. */
    line: 'channelOf' | 'destinationOf' | 'eventOf' | 'methodOf' | 'topicOf';
    read: (
        item: CollectionItem,
    ) => GrpcMessageItem | MessageItem | MqttMessageItem | SocketIoMessageItem | StompMessageItem;
    /** The address the message has of its own, the one worth saying; empty when it has none. */
    said: (message: HeldMessage) => string;
    /** The address as the field holds it. */
    written: (message: HeldMessage) => string;
};

function unlessBlank(value: string): string | undefined {
    return value.trim() === '' ? undefined : value;
}

export const MESSAGE_KINDS: Readonly<Record<MessageKind, MessageRules>> = {
    message: {
        address: INBOUND_ADDRESS.message,
        awaits: () => false,
        body: messageItemBody,
        changed: (value) => ({ channel: unlessBlank(value) }),
        empty: 'none',
        label: 'channel',
        line: 'channelOf',
        read: parseMessageItem,
        said: (message) => message.channel ?? '',
        written: (message) => message.channel ?? '',
    },
    socketio: {
        address: INBOUND_ADDRESS.socketio,
        awaits: (message) => message.expectAck?.enabled === true,
        body: socketIoMessageItemBody,
        changed: (value) => ({ event: unlessBlank(value) }),
        empty: null,
        label: 'event',
        line: 'eventOf',
        read: parseSocketIoMessageItem,
        said: (message) => ownEventOf(message) ?? '',
        written: (message) => message.event ?? '',
    },
    mqtt: {
        address: INBOUND_ADDRESS.mqtt,
        awaits: () => false,
        body: mqttMessageItemBody,
        changed: (value) => ({ topic: unlessBlank(value) }),
        empty: 'none',
        label: 'topic',
        line: 'topicOf',
        read: parseMqttMessageItem,
        said: (message) => message.topic ?? '',
        written: (message) => message.topic ?? '',
    },
    stomp: {
        address: INBOUND_ADDRESS.stomp,
        awaits: () => false,
        body: stompMessageItemBody,
        changed: (value) => ({ destination: unlessBlank(value) }),
        empty: 'none',
        label: 'destination',
        line: 'destinationOf',
        read: parseStompMessageItem,
        said: (message) => message.destination ?? '',
        written: (message) => message.destination ?? '',
    },
    'grpc-message': {
        // A reply of a call is judged by what its method answers, never by a message of the
        // collection: nothing that comes in is recognised by one.
        address: () => undefined,
        awaits: () => false,
        body: grpcMessageItemBody,
        changed: (value) => ({ method: unlessBlank(value) }),
        empty: 'none',
        label: 'method',
        line: 'methodOf',
        read: parseGrpcMessageItem,
        said: (message) => message.method ?? '',
        written: (message) => message.method ?? '',
    },
};
