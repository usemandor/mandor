import type { ErrorCode } from '@mandor/ipc';

import { rewriteItem } from '../composer/rewrite-item.js';
import { operationComposerStore } from './operation-composer-store.js';

/**
 * Puts the query and the variables the composer holds back into the operation they came from,
 * and leaves everything else of the file exactly as it is. An operation that is not being
 * composed, or one whose text already matches the file, is not written: a save without a change
 * is a no-op, not a write.
 */
export async function saveOperationInComposer(connectionId: string): Promise<ErrorCode | null> {
    const operation = operationComposerStore.getState().byConnection[connectionId];

    // Free text has no file behind it: a save with nobody to save is not an error.
    if (operation === undefined || !operation.dirty || operation.resource === '') {
        return null;
    }

    const failure = await rewriteItem(operation.resource, (current) => ({
        ...current,
        graphql: operation.graphql,
    }));

    if (failure === null) {
        operationComposerStore.getState().markSaved(connectionId, operation);
    }

    return failure;
}
