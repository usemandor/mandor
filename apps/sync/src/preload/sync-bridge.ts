import type { BridgeKit } from '@mandor/host/bridge-kit';
import type {
    BodyFilesArea,
    CodegenArea,
    CookiesArea,
    CoreBridge,
    GraphqlArea,
    GrpcArea,
    HistoryArea,
    RequestArea,
} from '@mandor/ipc';

import { createBodyFilesBridge } from './body-files-bridge.js';
import { createCodegenBridge } from './codegen-bridge.js';
import { createCookiesBridge } from './cookies-bridge.js';
import { createGraphqlBridge } from './graphql-bridge.js';
import { createGrpcContractBridge } from './grpc-bridge.js';
import { createHistoryBridge } from './history-bridge.js';
import { createRequestBridge } from './request-bridge.js';

/** What the window of Sync reaches: the core of every app, and the areas only Sync serves. */
export type SyncBridge = CoreBridge & {
    request: RequestArea;
    history: HistoryArea;
    graphql: GraphqlArea;
    grpc: GrpcArea;
    cookies: CookiesArea;
    codegen: CodegenArea;
    bodyFiles: BodyFilesArea;
};

/** The core as the host built it, and the areas of Sync beside it. */
export function syncBridgeOf(core: CoreBridge, kit: BridgeKit): SyncBridge {
    return {
        ...core,
        request: createRequestBridge(kit),
        history: createHistoryBridge(kit),
        graphql: createGraphqlBridge(kit),
        grpc: { ...core.grpc, ...createGrpcContractBridge(kit) },
        cookies: createCookiesBridge(kit),
        codegen: createCodegenBridge(kit),
        bodyFiles: createBodyFilesBridge(kit),
    };
}
