import type { GrpcBlock } from '../grpc/grpc-block.js';
import type { SendableBase } from './request-item.js';

/**
 * One gRPC request of the collection of Sync: an address, the metadata (its headers), auth,
 * scripts and examples like any request, and the call it makes.
 */
export type GrpcRequestItem = SendableBase & {
    grpc: GrpcBlock;
};
