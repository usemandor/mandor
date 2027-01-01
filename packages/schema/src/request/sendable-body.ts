import type { GraphqlBlock } from '../graphql/graphql-block.js';
import type { GrpcBlock } from '../grpc/grpc-block.js';
import type { RequestBody } from './request-body.js';

/**
 * A body as it leaves: one of a request of HTTP, the operation of a GraphQL request or the call of
 * a gRPC one. The formats that keep GraphQL as a body speak this too.
 */
export type SendableBody =
    RequestBody | ({ type: 'graphql' } & GraphqlBlock) | ({ type: 'grpc' } & GrpcBlock);

/** The body of one type; an intersection for the reason `RequestBodyOf` is one. */
export type SendableBodyOf<T extends SendableBody['type']> = SendableBody & { type: T };
