import { itemNameOf, itemPartsOf } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { createPendingWrites } from '@mandor/shell';

import { asyncBridge } from '../../../app/async-bridge.js';
import { tellItemWritten } from '../../../composer/item-written.js';
import { messagesStore } from '../messages-store.js';
import type { HeldMessage } from './held-message.js';
import { MESSAGE_KINDS } from './message-kinds.js';

type MessageWrite = {
    message: HeldMessage;
    before: HeldMessage | undefined;
    onError: (code: ErrorCode) => void;
};

const PENDING = createPendingWrites<string, MessageWrite>(writeNow);

/**
 * Puts an edited message on disk once the typing stops. There is no dirty mark, no save button
 * and no question on the way out, because every change is already on its way to the file.
 */
export function scheduleMessageWrite(
    resource: string,
    message: HeldMessage,
    onError: (code: ErrorCode) => void,
): void {
    // What a refusal goes back to is what the file holds: the edit before the last one, still
    // waiting with it, never reached the disk.
    const before = PENDING.waiting(resource)?.before ?? messagesStore.getState().messages[resource];

    messagesStore.getState().setMessage(resource, message);
    PENDING.schedule(resource, { message, before, onError });
}

/** Sends the write still waiting for the typing to stop now: the file is about to be read again. */
export function flushPendingMessageWrite(resource: string): Promise<void> {
    return PENDING.flush(resource);
}

/** A refusal puts the item back as it was and hands the code over to be told as a toast. */
async function writeNow(
    resource: string,
    { message, before, onError }: MessageWrite,
): Promise<void> {
    const parts = itemPartsOf(resource);

    if (parts === null) {
        return;
    }

    // The name the file takes decides whether the event written on the message is its own.
    const name = itemNameOf(resource, message.name);
    const result = await asyncBridge.collections.writeItem({
        fields: {
            kind: message.kind,
            name,
            ...MESSAGE_KINDS[message.kind].body({ ...message, name }),
        },
        path: parts.path,
        workspaceId: parts.workspaceId,
    });

    if (result.ok) {
        tellItemWritten(resource, 'tab');

        return;
    }

    if (before !== undefined) {
        messagesStore.getState().setMessage(resource, before);
    }

    onError(result.error.code);
}
