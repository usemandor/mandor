import type { SendableItem, SendableKind, SendableOf } from './sendable-item.js';

/** The mark a GraphQL request wears: it has no method of its own to show. */
export const GRAPHQL_MARK = 'GQL';

/** The mark a gRPC request wears, for the same reason. */
export const GRPC_MARK = 'GRPC';

const MARK_OF_KIND: { [K in SendableKind]: (item: SendableOf<K>) => string } = {
    request: (item) => item.method,
    graphql: () => GRAPHQL_MARK,
    grpc: () => GRPC_MARK,
};

function markOfKind<K extends SendableKind>(item: SendableOf<K>): string {
    return MARK_OF_KIND[item.kind](item);
}

/** The short word a request shows before its name: its method, `GQL` or `GRPC`. */
export function sendableItemMark(item: SendableItem): string {
    return markOfKind(item);
}
