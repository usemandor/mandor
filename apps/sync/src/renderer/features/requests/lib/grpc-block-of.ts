import { GRPC_REQUEST_ITEM_KIND, type GrpcBlock, type SendableItem } from '@mandor/schema';

/** The call a request carries: only a gRPC request has one. */
export function grpcBlockOf(request: SendableItem): GrpcBlock | undefined {
    if (request.kind !== GRPC_REQUEST_ITEM_KIND) {
        return undefined;
    }

    return request.grpc;
}
