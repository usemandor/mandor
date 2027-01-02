import type { CollectionItem } from '../collection/collection-item.js';
import { parseWith } from '../format/parse-with.js';
import type { GrpcMessageItem } from './grpc-message-item.js';
import { grpcMessageItemSchema } from './grpc-message-item-schema.js';

/** Reads the gRPC message inside one item of the collection. */
export function parseGrpcMessageItem(item: CollectionItem): GrpcMessageItem {
    return parseWith(grpcMessageItemSchema, { ...item.body, name: item.name });
}
