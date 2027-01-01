import type { BridgeKit } from '@mandor/host/bridge-kit';
import { CHANNELS, grpcContractResultSchema, type GrpcArea } from '@mandor/ipc';

/** The contracts of gRPC requests, beside the definitions the core serves. Validated here. */
export function createGrpcContractBridge(kit: BridgeKit): Pick<GrpcArea, 'contract'> {
    return {
        contract: (input) => kit.call(CHANNELS.grpcContract, grpcContractResultSchema, input),
    };
}
