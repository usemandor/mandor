import {
    type CollectionItemFields,
    type GraphqlBlock,
    OPERATION_ITEM_KIND,
    parseCollectionItem,
    parseOperationItem,
} from '@mandor/schema';

import { operationComposerStore } from './operation-composer-store.js';

function graphqlOf(fields: CollectionItemFields): GraphqlBlock | null {
    try {
        const item = parseCollectionItem(fields);

        // The schema fills what is missing, so a file of another kind would read as an empty one.
        return item.kind === OPERATION_ITEM_KIND ? parseOperationItem(item).graphql : null;
    } catch {
        return null;
    }
}

/**
 * Mounts on a connection the operation read from a file, as the file has it. A file that is no
 * operation mounts nothing, and answers false.
 */
export function placeOperation(
    connectionId: string,
    { name, resource }: { name: string; resource: string },
    fields: CollectionItemFields,
): boolean {
    const graphql = graphqlOf(fields);

    if (graphql === null) {
        return false;
    }

    operationComposerStore.getState().select(connectionId, { graphql, name, resource });

    return true;
}
