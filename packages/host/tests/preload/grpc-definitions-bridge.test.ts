import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { bridgeKitOf } from '../../src/preload/bridge-kit.js';
import { createGrpcDefinitionsBridge } from '../../src/preload/grpc-definitions-bridge.js';
import { spyBridgeIpc } from '../../src/testing/spy-bridge-ipc.js';

describe('the bridge of the gRPC definitions', () => {
    it('lists, adds, renames and drops them on the channels that own each', async () => {
        const ipc = spyBridgeIpc({
            [CHANNELS.grpcDefinitionList]: { ok: true, value: [] },
            [CHANNELS.grpcDefinitionAdd]: { ok: true, value: null },
            [CHANNELS.grpcDefinitionRename]: { ok: true, value: {} },
            [CHANNELS.grpcDefinitionDelete]: { ok: true, value: {} },
        });
        const bridge = createGrpcDefinitionsBridge(bridgeKitOf(ipc));

        await bridge.definitions({ workspaceId: 'demo' });
        await bridge.addDefinition({ workspaceId: 'demo', from: 'files' });
        await bridge.renameDefinition({ workspaceId: 'demo', id: 'echo', name: 'Echo' });
        await bridge.deleteDefinition({ workspaceId: 'demo', id: 'echo' });

        expect(ipc.calls.map(([channel]) => channel)).toEqual([
            CHANNELS.grpcDefinitionList,
            CHANNELS.grpcDefinitionAdd,
            CHANNELS.grpcDefinitionRename,
            CHANNELS.grpcDefinitionDelete,
        ]);
    });
});
