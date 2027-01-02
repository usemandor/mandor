import type { z } from 'zod';

import { requestSendRequestSchema } from '../request/request-send.js';
import { resultSchema } from '../result/result-schema.js';
import { grpcContractSummarySchema } from './grpc-contract-summary.js';

/**
 * Asks for the contract a request on screen is written against: its definition, or what its
 * server describes, reached the way a send reaches it. It is not a send and never reaches the
 * history.
 */
export const grpcContractRequestSchema = requestSendRequestSchema.omit({
    sendId: true,
    skipScripts: true,
});

export const grpcContractResultSchema = resultSchema(grpcContractSummarySchema);

export type GrpcContractRequest = z.infer<typeof grpcContractRequestSchema>;
