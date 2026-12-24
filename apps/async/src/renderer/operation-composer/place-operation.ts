import {
    type CollectionItemFields,
    type GraphqlBlock,
    parseCollectionItem,
    parseOperationItem,
} from '@mandor/schema';

import { operationComposerStore } from './operation-composer-store.js';

/** What a composer opens with when the file could not be read or is not an operation. */
const EMPTY_GRAPHQL: GraphqlBlock = { query: '', variables: '' };

function graphqlOf(fields: CollectionItemFields | null): GraphqlBlock {
    if (fields === null) {
        return EMPTY_GRAPHQL;
    }

    try {
        return parseOperationItem(parseCollectionItem(fields)).graphql;
    } catch {
        return EMPTY_GRAPHQL;
    }
}

/** Mounts on a connection the operation read from a file, as the file has it. */
export function placeOperation(
    connectionId: string,
    { name, resource }: { name: string; resource: string },
    fields: CollectionItemFields | null,
): void {
    operationComposerStore.getState().select(connectionId, {
        graphql: graphqlOf(fields),
        name,
        resource,
    });
}
