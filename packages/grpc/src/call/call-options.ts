import type { Contract, MethodSummary } from '../contract/contract.js';
import type { GrpcConnection } from '../network/grpc-connection.js';

import type { ReportHandler } from './report-queue.js';

export type GrpcCallOptions = GrpcConnection & {
    contract: Contract;
    method: MethodSummary;
    /** No deadline unless the request asks for one; zero asks for none. */
    deadlineMs?: number | undefined;
    /** Writes the fields of a response that hold their default. On unless turned off. */
    includeDefaults?: boolean | undefined;
    onReport: ReportHandler;
};
