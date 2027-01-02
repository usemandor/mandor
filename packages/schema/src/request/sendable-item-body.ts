import { GRAPHQL_REQUEST_ITEM_KIND } from './graphql-request-item-kind.js';
import type { GraphqlRequestItem } from './graphql-request-item.js';
import { GRPC_REQUEST_ITEM_KIND } from './grpc-request-item-kind.js';
import type { GrpcRequestItem } from './grpc-request-item.js';
import { addressBody, closingBody, requestItemBody } from './request-item-body.js';
import { REQUEST_ITEM_KIND } from './request-item-kind.js';
import type { SendableItem, SendableKind, SendableOf } from './sendable-item.js';

/**
 * A GraphQL request writes its operation where a request of HTTP writes method and body, and the
 * saved schema it reads, if any; without one the key leaves the file and introspection rules.
 */
function graphqlItemBody(item: GraphqlRequestItem): Record<string, unknown> {
    return {
        ...addressBody(item),
        graphql: item.graphql,
        schema: item.schema,
        ...closingBody(item),
    };
}

/** A gRPC request writes its call where a request of HTTP writes method and body. */
function grpcItemBody(item: GrpcRequestItem): Record<string, unknown> {
    return {
        ...addressBody(item),
        grpc: item.grpc,
        ...closingBody(item),
    };
}

const BODY_OF_KIND: { [K in SendableKind]: (item: SendableOf<K>) => Record<string, unknown> } = {
    [REQUEST_ITEM_KIND]: requestItemBody,
    [GRAPHQL_REQUEST_ITEM_KIND]: graphqlItemBody,
    [GRPC_REQUEST_ITEM_KIND]: grpcItemBody,
};

function bodyOfKind<K extends SendableKind>(item: SendableOf<K>): Record<string, unknown> {
    return BODY_OF_KIND[item.kind](item);
}

/** The keys a sendable item writes beside the envelope of the collection, chosen by its kind. */
export function sendableItemBody(item: SendableItem): Record<string, unknown> {
    return bodyOfKind(item);
}
