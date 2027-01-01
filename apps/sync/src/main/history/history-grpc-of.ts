import { GRPC_REQUEST_ITEM_KIND, type HistoryGrpc, type SendableItem } from '@mandor/schema';

/**
 * The block a send of gRPC leaves in its entry: the method it called and the definition that
 * described it, which the url does not say and no header carries. The message is the body that left.
 */
export function historyGrpcOf(item: SendableItem): HistoryGrpc | undefined {
    if (item.kind !== GRPC_REQUEST_ITEM_KIND) {
        return undefined;
    }

    const { method, definition } = item.grpc;

    return definition === undefined ? { method } : { method, definition };
}
