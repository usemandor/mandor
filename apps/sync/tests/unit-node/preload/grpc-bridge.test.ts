import { bridgeKitOf } from '@mandor/host/bridge-kit';
import { spyBridgeIpc } from '@mandor/host/testing/bridge';
import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createGrpcContractBridge } from '../../../src/preload/grpc-bridge.js';

describe('the grpc bridge of Request', () => {
    /** What main answers is validated here: an answer out of contract is a bug in main. */
    it('asks for a contract on its channel and throws on an answer out of contract', async () => {
        const ipc = spyBridgeIpc({ [CHANNELS.grpcContract]: { ok: true, value: {} } });
        const bridge = createGrpcContractBridge(bridgeKitOf(ipc));
        const asked = { workspaceId: 'demo' } as Parameters<typeof bridge.contract>[0];

        await expect(bridge.contract(asked)).rejects.toThrow();
        expect(ipc.calls).toEqual([[CHANNELS.grpcContract, asked]]);
    });
});
