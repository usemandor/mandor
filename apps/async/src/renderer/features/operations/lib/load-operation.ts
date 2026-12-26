import { parseCollectionItem, parseOperationItem, type OperationItem } from '@mandor/schema';

import { createItemReads } from '../../../composer/item-reads.js';
import { operationsStore } from '../operations-store.js';
import { flushPendingOperationWrite } from './pending-operation-write.js';

/** A body Mandor cannot read is a file fault, not a crash: the tab says so and stays open. */
export function operationOf(fields: unknown): OperationItem | null {
    try {
        return parseOperationItem(parseCollectionItem(fields));
    } catch {
        return null;
    }
}

export const { load: loadOperation, reload: reloadOperation } = createItemReads<OperationItem>({
    parse: operationOf,
    shown: (resource) => operationsStore.getState().operations[resource],
    show: (resource, operation) => {
        operationsStore.getState().setOperation(resource, operation);
    },
    reading: (resource) => operationsStore.getState().reading.includes(resource),
    beginRead: (resource) => {
        operationsStore.getState().beginRead(resource);
    },
    finishRead: (resource, operation) => {
        operationsStore.getState().finishRead(resource, operation);
    },
    flush: flushPendingOperationWrite,
});
