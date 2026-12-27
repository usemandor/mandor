import { parseCollectionItem } from '@mandor/schema';

import { messageKindNamed } from '../../../composer/composed-kind.js';
import { createItemReads } from '../../../composer/item-reads.js';
import { messagesStore } from '../messages-store.js';
import type { HeldMessage } from './held-message.js';
import { MESSAGE_KINDS } from './message-kinds.js';
import { flushPendingMessageWrite } from './pending-message-write.js';

/** A body Mandor cannot read is a file fault, not a crash: the tab says so and stays open. */
function messageOf(fields: unknown): HeldMessage | null {
    try {
        const item = parseCollectionItem(fields);
        const kind = messageKindNamed(item.kind);

        return kind === undefined ? null : { ...MESSAGE_KINDS[kind].read(item), kind };
    } catch {
        return null;
    }
}

export const { load: loadMessage, reload: reloadMessage } = createItemReads<HeldMessage>({
    parse: messageOf,
    shown: (resource) => messagesStore.getState().messages[resource],
    show: (resource, message) => {
        messagesStore.getState().setMessage(resource, message);
    },
    reading: (resource) => messagesStore.getState().reading.includes(resource),
    beginRead: (resource) => {
        messagesStore.getState().beginRead(resource);
    },
    finishRead: (resource, message) => {
        messagesStore.getState().finishRead(resource, message);
    },
    flush: flushPendingMessageWrite,
});
