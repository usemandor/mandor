import type { Result } from '../result/result.js';
import type { GrpcContractRequest } from './grpc-contract-read.js';
import type { GrpcContractSummary } from './grpc-contract-summary.js';
import type { GrpcDefinitionsArea } from './grpc-definitions-area.js';

/** What Sync asks of gRPC: the definitions, and the contract a request is written against. */
export type GrpcArea = GrpcDefinitionsArea & {
    /** The services, methods and message shapes of the contract of a request. */
    contract: (input: GrpcContractRequest) => Promise<Result<GrpcContractSummary>>;
};
