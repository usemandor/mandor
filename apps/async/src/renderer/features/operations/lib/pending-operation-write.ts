import { itemNameOf, itemPartsOf } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { OPERATION_ITEM_KIND, operationItemBody, type OperationItem } from '@mandor/schema';
import { createPendingWrites } from '@mandor/shell';

import { asyncBridge } from '../../../app/async-bridge.js';
import { tellItemWritten } from '../../../composer/item-written.js';
import { operationsStore } from '../operations-store.js';

type OperationWrite = {
    operation: OperationItem;
    before: OperationItem | undefined;
    onError: (code: ErrorCode) => void;
};

const PENDING = createPendingWrites<string, OperationWrite>(writeNow);

/**
 * Puts an edited operation on disk once the typing stops. There is no dirty mark, no save button
 * and no question on the way out, because every change is already on its way to the file.
 */
export function scheduleOperationWrite(
    resource: string,
    operation: OperationItem,
    onError: (code: ErrorCode) => void,
): void {
    // What a refusal goes back to is what the file holds: the edit before the last one, still
    // waiting with it, never reached the disk.
    const before =
        PENDING.waiting(resource)?.before ?? operationsStore.getState().operations[resource];

    operationsStore.getState().setOperation(resource, operation);
    PENDING.schedule(resource, { operation, before, onError });
}

/** Sends the write still waiting for the typing to stop now: the file is about to be read again. */
export function flushPendingOperationWrite(resource: string): Promise<void> {
    return PENDING.flush(resource);
}

/** A refusal puts the item back as it was and hands the code over to be told as a toast. */
async function writeNow(
    resource: string,
    { operation, before, onError }: OperationWrite,
): Promise<void> {
    const parts = itemPartsOf(resource);

    if (parts === null) {
        return;
    }

    const result = await asyncBridge.collections.writeItem({
        fields: {
            kind: OPERATION_ITEM_KIND,
            name: itemNameOf(resource, operation.name),
            ...operationItemBody(operation),
        },
        path: parts.path,
        workspaceId: parts.workspaceId,
    });

    if (result.ok) {
        tellItemWritten(resource, 'tab');

        return;
    }

    if (before !== undefined) {
        operationsStore.getState().setOperation(resource, before);
    }

    onError(result.error.code);
}
