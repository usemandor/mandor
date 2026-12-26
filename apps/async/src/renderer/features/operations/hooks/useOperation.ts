import { useItemFromDisk } from '@mandor/collections';
import type { OperationItem } from '@mandor/schema';
import { useStore } from 'zustand';

import { loadOperation, reloadOperation } from '../lib/load-operation.js';
import { operationsStore } from '../operations-store.js';

/**
 * The operation behind one resource, read the first time somebody looks at it. Two tabs of the
 * same item share the entry, so what one of them saves the other one sees. The file changing on
 * disk without the window reads it again.
 */
export function useOperation(resource: string): OperationItem | undefined {
    useItemFromDisk(resource, { load: loadOperation, reload: reloadOperation });

    return useStore(operationsStore, (state) => state.operations[resource]);
}
