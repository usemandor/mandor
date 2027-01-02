import type { GrpcArea } from '../grpc/grpc-area.js';
import type { GrpcContractSummary } from '../grpc/grpc-contract-summary.js';
import { success } from '../result/success.js';

export function noGrpcContract(): GrpcContractSummary {
    return { services: [], definitions: '{}', missing: [] };
}

/** The gRPC area a test gets when it says nothing about it: no definition and no service. */
export function defaultGrpc(): GrpcArea {
    return {
        definitions: () => Promise.resolve(success([])),
        addDefinition: () => Promise.resolve(success(null)),
        renameDefinition: () => Promise.resolve(success({})),
        deleteDefinition: () => Promise.resolve(success({})),
        contract: () => Promise.resolve(success(noGrpcContract())),
    };
}
