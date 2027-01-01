import { bridgeKitOf } from '@mandor/host/bridge-kit';
import { spyBridgeIpc } from '@mandor/host/testing/bridge';
import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createGrpcBridge } from '../../../src/preload/grpc-bridge.js';

const ONE = { workspaceId: 'demo', id: 'echo' };

describe('the grpc bridge', () => {
    it('keeps, renames and drops a definition on the channels that own them', async () => {
        const ipc = spyBridgeIpc({
            [CHANNELS.grpcDefinitionAdd]: { ok: true, value: null },
            [CHANNELS.grpcDefinitionRename]: { ok: true, value: {} },
            [CHANNELS.grpcDefinitionDelete]: { ok: true, value: {} },
        });
        const bridge = createGrpcBridge(bridgeKitOf(ipc));
        const added = { workspaceId: 'demo', from: 'files' as const };
        const renamed = { ...ONE, name: 'Echo' };

        expect(await bridge.addDefinition(added)).toEqual({ ok: true, value: null });
        expect(await bridge.renameDefinition(renamed)).toEqual({ ok: true, value: {} });
        expect(await bridge.deleteDefinition(ONE)).toEqual({ ok: true, value: {} });
        expect(ipc.calls).toEqual([
            [CHANNELS.grpcDefinitionAdd, added],
            [CHANNELS.grpcDefinitionRename, renamed],
            [CHANNELS.grpcDefinitionDelete, ONE],
        ]);
    });

    /** What main answers is validated here: an answer out of contract is a bug in main. */
    it('throws on an answer that does not match its contract', async () => {
        const bridge = createGrpcBridge(
            bridgeKitOf(spyBridgeIpc({ [CHANNELS.grpcDefinitionList]: { ok: true, value: {} } })),
        );

        await expect(bridge.definitions({ workspaceId: 'demo' })).rejects.toThrow();
    });
});
