import { writtenNothing } from './written-nothing.js';
import { operationComposerStore } from './operation-composer-store.js';

/**
 * Whether the composer of the connection holds something closing would lose: an edit of an
 * operation of the collection that no save put back yet, or text written in the connection, which
 * no file holds.
 */
export function operationComposerUnsaved(connectionId: string): boolean {
    const operation = operationComposerStore.getState().byConnection[connectionId];

    if (operation === undefined) {
        return false;
    }

    return operation.resource === '' ? !writtenNothing(operation.graphql) : operation.dirty;
}
