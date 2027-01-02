import { runOperationName } from '@mandor/graphql';
import {
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    type HistoryGraphql,
    REQUEST_ITEM_KIND,
    type SendableItem,
    type SendableKind,
    type SendableOf,
} from '@mandor/schema';

/** What each kind of request adds to its entry: a request of HTTP nothing, GraphQL its operation. */
const GRAPHQL_OF_KIND: {
    [K in SendableKind]: (item: SendableOf<K>) => HistoryGraphql | undefined;
} = {
    [REQUEST_ITEM_KIND]: () => undefined,
    [GRAPHQL_REQUEST_ITEM_KIND]: ({ graphql }) => {
        const operationName = runOperationName(graphql.query, graphql.operationName);

        return operationName === undefined ? {} : { operationName };
    },
    [GRPC_REQUEST_ITEM_KIND]: () => undefined,
};

function graphqlOfKind<K extends SendableKind>(item: SendableOf<K>): HistoryGraphql | undefined {
    return GRAPHQL_OF_KIND[item.kind](item);
}

/**
 * The block a send of GraphQL leaves in its entry: the name of the operation that ran, from the
 * query as it was written, which no variable of the environment touches. A request of HTTP has
 * none, and its entry stays as the versions before this one wrote it.
 */
export function historyGraphqlOf(item: SendableItem): HistoryGraphql | undefined {
    return graphqlOfKind(item);
}
