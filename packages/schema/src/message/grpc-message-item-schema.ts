import { z } from 'zod';

import type { GrpcMessageItem } from './grpc-message-item.js';
import { MESSAGE_FIELDS_SHAPE } from './message-fields.js';

/** The gRPC message as one flat record, envelope name included. */
export const grpcMessageItemSchema = z.object({
    ...MESSAGE_FIELDS_SHAPE,
    method: z.string().regex(/\S/).optional(),
}) satisfies z.ZodType<GrpcMessageItem>;
