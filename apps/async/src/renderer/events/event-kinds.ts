import {
    type CollectionItem,
    type CollectionItemFields,
    ownEventOf,
    parseCollectionItem,
    parseMessageItem,
    parseSocketIoMessageItem,
} from '@mandor/schema';

import { composedKindNamed, type MessageKind } from '../composer/composed-kind.js';
import {
    type ComposerEvent,
    composerEventsStore,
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
