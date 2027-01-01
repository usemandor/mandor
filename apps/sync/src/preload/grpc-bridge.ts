import type { BridgeKit } from '@mandor/host/bridge-kit';
import { createGrpcDefinitionsBridge } from '@mandor/host/grpc-definitions-bridge';
import { CHANNELS, grpcContractResultSchema, type GrpcArea } from '@mandor/ipc';

/** The contracts of gRPC requests. Every answer is validated at this edge. */
export function createGrpcBridge(kit: BridgeKit): GrpcArea {
    return {
        ...createGrpcDefinitionsBridge(kit),
        contract: (input) => kit.call(CHANNELS.grpcContract, grpcContractResultSchema, input),
    };
}
