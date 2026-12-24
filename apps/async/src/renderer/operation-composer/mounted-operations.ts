import { operationComposerStore } from './operation-composer-store.js';

/** The operations of the collection the connections hold; free text has no file to name. */
export function mountedOperations() {
    return Object.entries(operationComposerStore.getState().byConnection).flatMap(
        ([connectionId, operation]) =>
            operation === undefined || operation.resource === ''
                ? []
                : [{ connectionId, name: operation.name, resource: operation.resource }],
    );
}
