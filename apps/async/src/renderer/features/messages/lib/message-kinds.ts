import {
    type CollectionItem,
    eventOfMessage,
    type MessageItem,
    messageItemBody,
    parseMessageItem,
    parseSocketIoMessageItem,
    type SocketIoMessageItem,
    socketIoMessageItemBody,
} from '@mandor/schema';

import type { MessageKind } from '../../../composer/composed-kind.js';
import type { HeldMessage } from './held-message.js';

/** What one kind of message does its own way. */
type MessageRules = {
    /** What a frame coming in is recognised by. */
    address: (message: HeldMessage) => string | undefined;
    body: (message: HeldMessage) => Record<string, unknown>;
    /** What the field over the strip takes from what is typed in it: blank writes nothing. */
    changed: (value: string) => Partial<HeldMessage>;
    /** What that field says while empty; null stands for the name of the message. */
    empty: 'noChannel' | null;
    label: 'channelLabel' | 'eventLabel';
    read: (item: CollectionItem) => MessageItem | SocketIoMessageItem;
    written: (message: HeldMessage) => string;
};

function unlessBlank(value: string): string | undefined {
    return value.trim() === '' ? undefined : value;
}

export const MESSAGE_KINDS: Readonly<Record<MessageKind, MessageRules>> = {
    message: {
        address: (message) => message.channel,
        body: messageItemBody,
        changed: (value) => ({ channel: unlessBlank(value) }),
        empty: 'noChannel',
        label: 'channelLabel',
        read: parseMessageItem,
        written: (message) => message.channel ?? '',
    },
    socketio: {
        address: eventOfMessage,
        body: socketIoMessageItemBody,
        changed: (value) => ({ event: unlessBlank(value) }),
        empty: null,
        label: 'eventLabel',
        read: parseSocketIoMessageItem,
        written: (message) => message.event ?? '',
    },
};
