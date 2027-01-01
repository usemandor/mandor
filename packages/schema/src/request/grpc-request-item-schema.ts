import type { z } from 'zod';

import { grpcBlockSchema } from '../grpc/grpc-block.js';
import type { GrpcRequestItem } from './grpc-request-item.js';
import { requestItemFields, withExampleSchemas } from './request-item-schema.js';

/** The fields of a gRPC request: those of a request of HTTP, without method nor anything of a body. */
export const grpcRequestItemFields = requestItemFields
    .omit({ method: true, body: true, bodySchema: true, bodyRequired: true })
    .extend({ grpc: grpcBlockSchema.default({ method: '', message: '' }) });

/** The gRPC request as one flat record, envelope name included. */
export const grpcRequestItemSchema = grpcRequestItemFields.transform(
    withExampleSchemas,
) satisfies z.ZodType<GrpcRequestItem>;
