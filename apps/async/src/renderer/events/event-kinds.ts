import {
    type CollectionItem,
    type CollectionItemFields,
    ownEventOf,
    parseCollectionItem,
    parseMessageItem,
    parseSocketIoMessageItem,
} from '@mandor/schema';

import type { MessageKind } from '../composer/composed-kind.js';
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
    /** What it opens with when the file could not be read. */
    empty: Held;
};

const PLAIN: Held = { event: '', payload: '', payloadType: 'json', schema: '' };

export const NO_WAIT = { enabled: false, timeoutMs: 10_000 };

function readMessage(item: CollectionItem): Held {
    const message = parseMessageItem(item);

    return {
        event: '',
        payload: message.payload,
        payloadType: message.payloadType,
        schema: message.schema ?? '',
    };
}

function readSocketIoMessage(item: CollectionItem): Held {
    const message = parseSocketIoMessageItem(item);

    return {
        event: ownEventOf(message) ?? '',
        expectAck: message.expectAck ?? NO_WAIT,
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
        empty: PLAIN,
        read: readMessage,
        store: composerEventsStore,
    },
    socketio: {
        address: socketIoAddress,
        empty: { ...PLAIN, expectAck: NO_WAIT },
        read: readSocketIoMessage,
        store: socketIoComposerStore,
    },
};

/** What the composer of a kind opens with for the fields of a file, or for none. */
export function heldOf(kind: MessageKind, fields: CollectionItemFields | null): Held {
    const { empty, read } = EVENT_KINDS[kind];

    if (fields === null) {
        return empty;
    }

    try {
        return read(parseCollectionItem(fields));
    } catch {
        return empty;
    }
}
