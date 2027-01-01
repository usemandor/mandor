import type { BridgeKit } from '@mandor/host/bridge-kit';
import {
    CHANNELS,
    emptyResultSchema,
    grpcContractResultSchema,
    grpcDefinitionAddResultSchema,
    grpcDefinitionListResultSchema,
    type GrpcArea,
} from '@mandor/ipc';

/** The contracts of gRPC requests. Every answer is validated at this edge. */
export function createGrpcBridge({ call }: BridgeKit): GrpcArea {
    return {
        definitions: (input) =>
            call(CHANNELS.grpcDefinitionList, grpcDefinitionListResultSchema, input),
        addDefinition: (input) =>
            call(CHANNELS.grpcDefinitionAdd, grpcDefinitionAddResultSchema, input),
        renameDefinition: (input) => call(CHANNELS.grpcDefinitionRename, emptyResultSchema, input),
        deleteDefinition: (input) => call(CHANNELS.grpcDefinitionDelete, emptyResultSchema, input),
        contract: (input) => call(CHANNELS.grpcContract, grpcContractResultSchema, input),
    };
}
