import type { ErrorCode } from '@mandor/ipc';

import { createItemWrites } from '../../../composer/item-writes.js';
import { messagesStore } from '../messages-store.js';

import type { HeldMessage } from './held-message.js';
import { MESSAGE_KINDS } from './message-kinds.js';

const WRITES = createItemWrites<HeldMessage>({
    shown: (resource) => messagesStore.getState().messages[resource],
    show: (resource, message) => {
        messagesStore.getState().setMessage(resource, message);
    },
    fieldsOf: (message, name) => ({
        kind: message.kind,
        name,
        ...MESSAGE_KINDS[message.kind].body({ ...message, name }),
    }),
});

/** Puts an edited message on screen and, once the typing stops, on disk. */
export function scheduleMessageWrite(
    resource: string,
    message: HeldMessage,
    onError: (code: ErrorCode) => void,
): void {
    WRITES.schedule(resource, message, onError);
}

/** Sends the write still waiting for the typing to stop now: the file is about to be read again. */
export function flushPendingMessageWrite(resource: string): Promise<void> {
    return WRITES.flush(resource);
}
