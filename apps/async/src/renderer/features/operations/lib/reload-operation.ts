import { itemPartsOf } from '@mandor/collections';

import { asyncBridge } from '../../../app/async-bridge.js';
import { createLatestReadByKey } from '../../../composer/latest-read-by-key.js';
import { operationsStore } from '../operations-store.js';

import { operationOf } from './load-operation.js';
import { flushPendingOperationWrite } from './pending-operation-write.js';

const turnOf = createLatestReadByKey();

/**
 * Reads one operation again because its file changed on disk without the window. What was typed
 * goes to main first, and what is typed while the file is read stands, so the read never
 * erases either. An item that cannot be read keeps what the window already shows: the next
 * change of the file will say more than a half-written one.
 */
export async function reloadOperation(resource: string): Promise<void> {
    const parts = itemPartsOf(resource);

    if (parts === null) {
        return;
    }

    const latest = turnOf(resource);
    const shown = operationsStore.getState().operations[resource];

    await flushPendingOperationWrite(resource);

    const result = await asyncBridge.collections.readItem({
        path: parts.path,
        workspaceId: parts.workspaceId,
    });

    if (!result.ok || !latest() || operationsStore.getState().operations[resource] !== shown) {
        return;
    }

    const operation = operationOf(result.value);

    if (operation !== null) {
        operationsStore.getState().setOperation(resource, operation);
    }
}
