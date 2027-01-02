import type { GrpcMessageItem } from './grpc-message-item.js';
import { messageFieldsBody } from './message-fields-body.js';

/** The keys a gRPC message writes beside the envelope of the collection. */
export function grpcMessageItemBody(message: GrpcMessageItem): Record<string, unknown> {
    const { method } = message;

    return {
        method: method?.trim() === '' ? undefined : method,
        ...messageFieldsBody(message),
    };
}
