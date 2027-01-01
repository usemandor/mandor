import type { GrpcDefinitionEntry } from '@mandor/schema';

import type { Result } from '../result/result.js';
import type { GrpcContractRequest } from './grpc-contract-read.js';
import type { GrpcContractSummary } from './grpc-contract-summary.js';
import type {
    GrpcDefinitionAddRequest,
    GrpcDefinitionDeleteRequest,
    GrpcDefinitionListRequest,
    GrpcDefinitionRenameRequest,
} from './grpc-definitions.js';

/** The contracts gRPC requests are written against. Only Sync serves it. */
export type GrpcArea = {
    definitions: (input: GrpcDefinitionListRequest) => Promise<Result<GrpcDefinitionEntry[]>>;
    /** Adds the `.proto` files the person chooses, or reads them again into one that is there. */
    addDefinition: (input: GrpcDefinitionAddRequest) => Promise<Result<GrpcDefinitionEntry | null>>;
    renameDefinition: (input: GrpcDefinitionRenameRequest) => Promise<Result<object>>;
    deleteDefinition: (input: GrpcDefinitionDeleteRequest) => Promise<Result<object>>;
    /** The services, methods and message shapes of the contract of a request. */
    contract: (input: GrpcContractRequest) => Promise<Result<GrpcContractSummary>>;
};
