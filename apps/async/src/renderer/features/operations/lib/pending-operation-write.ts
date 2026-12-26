import type { ErrorCode } from '@mandor/ipc';
import { OPERATION_ITEM_KIND, operationItemBody, type OperationItem } from '@mandor/schema';

import { createItemWrites } from '../../../composer/item-writes.js';
import { operationsStore } from '../operations-store.js';

const WRITES = createItemWrites<OperationItem>({
    shown: (resource) => operationsStore.getState().operations[resource],
    show: (resource, operation) => {
        operationsStore.getState().setOperation(resource, operation);
    },
    fieldsOf: (operation, name) => ({
        kind: OPERATION_ITEM_KIND,
        name,
        ...operationItemBody(operation),
    }),
});

/** Puts an edited operation on screen and, once the typing stops, on disk. */
export function scheduleOperationWrite(
    resource: string,
    operation: OperationItem,
    onError: (code: ErrorCode) => void,
): void {
    WRITES.schedule(resource, operation, onError);
}

/** Sends the write still waiting for the typing to stop now: the file is about to be read again. */
export function flushPendingOperationWrite(resource: string): Promise<void> {
    return WRITES.flush(resource);
}
