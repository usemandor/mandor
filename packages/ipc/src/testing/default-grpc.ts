import type { GrpcArea } from '../grpc/grpc-area.js';
import { success } from '../result/success.js';

/** The gRPC area a test gets when it says nothing about it: no definition and no service. */
export function defaultGrpc(): GrpcArea {
    return {
        definitions: () => Promise.resolve(success([])),
        addDefinition: () => Promise.resolve(success(null)),
        renameDefinition: () => Promise.resolve(success({})),
        deleteDefinition: () => Promise.resolve(success({})),
        contract: () => Promise.resolve(success({ services: [], definitions: '{}', missing: [] })),
    };
}
