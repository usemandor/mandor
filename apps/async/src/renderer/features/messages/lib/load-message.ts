import { itemPartsOf } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { parseCollectionItem } from '@mandor/schema';

import { asyncBridge } from '../../../app/async-bridge.js';
import { messageKindNamed } from '../../../composer/composed-kind.js';
import { messagesStore } from '../messages-store.js';
import type { HeldMessage } from './held-message.js';
import { MESSAGE_KINDS } from './message-kinds.js';

/** A body Mandor cannot read is a file fault, not a crash: the tab says so and stays open. */
export function messageOf(fields: unknown): HeldMessage | null {
    try {
        const item = parseCollectionItem(fields);
        const kind = messageKindNamed(item.kind);

        return kind === undefined ? null : { ...MESSAGE_KINDS[kind].read(item), kind };
    } catch {
        return null;
    }
}

type ItemParts = NonNullable<ReturnType<typeof itemPartsOf>>;

/** The reads in flight, for whoever asks for an item while another one is bringing it. */
const READING = new Map<string, Promise<ErrorCode | null>>();

/**
 * Brings one item off disk, once. The guard is taken before the first await, so the second view
 * of the same item finds the read already in flight and waits for it. The fault is answered to
 * the first one only, so it is told once.
 */
export async function loadMessage(resource: string): Promise<ErrorCode | null> {
    const parts = itemPartsOf(resource);
    const state = messagesStore.getState();

    if (parts === null || state.messages[resource] !== undefined) {
        return null;
    }

    if (state.reading.includes(resource)) {
        await READING.get(resource);

        return null;
    }

    const read = readMessage(resource, parts).finally(() => {
        // Leaving the origin starts the guard over: a later read may own the place by now.
        if (READING.get(resource) === read) {
            READING.delete(resource);
        }
    });

    READING.set(resource, read);

    return read;
}

async function readMessage(resource: string, parts: ItemParts): Promise<ErrorCode | null> {
    messagesStore.getState().beginRead(resource);

    const result = await asyncBridge.collections.readItem({
        path: parts.path,
        workspaceId: parts.workspaceId,
    });

    if (!result.ok) {
        messagesStore.getState().finishRead(resource, null);

        return result.error.code;
    }

    const message = messageOf(result.value);

    messagesStore.getState().finishRead(resource, message);

    return message === null ? 'fs-read' : null;
}
