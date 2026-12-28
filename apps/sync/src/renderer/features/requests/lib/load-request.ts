import { itemPartsOf, readItemFile } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { parseCollectionItem, parseSendableItem, type SendableItem } from '@mandor/schema';

import { requestsStore } from '../requests-store.js';

/** A body Mandor cannot read is a file fault, not a crash: the tab says so and stays open. */
export function requestOf(fields: unknown): SendableItem | null {
    try {
        return parseSendableItem(parseCollectionItem(fields));
    } catch {
        return null;
    }
}

/**
 * Brings one item off disk, once. The guard is taken before the first await, so the second view
 * of the same item finds the read already in flight and waits for the answer of the first.
 */
export async function loadRequest(resource: string): Promise<ErrorCode | null> {
    const parts = itemPartsOf(resource);
    const state = requestsStore.getState();

    if (parts === null || state.requests[resource] !== undefined) {
        return null;
    }

    if (state.reading.includes(resource)) {
        return null;
    }

    state.beginRead(resource);

    const result = await readItemFile(parts);

    if (result?.ok !== true) {
        requestsStore.getState().finishRead(resource, null);

        return result?.error.code ?? null;
    }

    const request = requestOf(result.value);

    requestsStore.getState().finishRead(resource, request);

    return request === null ? 'fs-read' : null;
}
