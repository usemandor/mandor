import type { CollectionItem } from '../collection/collection-item.js';
import { FormatError } from '../format/format-error.js';
import { parseWith } from '../format/parse-with.js';
import { GRPC_REQUEST_ITEM_KIND } from './grpc-request-item-kind.js';
import type { GrpcRequestItem } from './grpc-request-item.js';
import { grpcRequestItemSchema } from './grpc-request-item-schema.js';

/** Reads the gRPC request of an item; an item of another kind is refused. */
export function parseGrpcRequestItem(item: CollectionItem): GrpcRequestItem {
    if (item.kind !== GRPC_REQUEST_ITEM_KIND) {
        throw new FormatError(['kind']);
    }

    return parseWith(grpcRequestItemSchema, { ...item.body, name: item.name });
}
