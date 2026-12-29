import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createBridgeCall } from '../../../src/preload/bridge-call.js';
import { createResponseBridge } from '../../../src/preload/bridges/response-bridge.js';
import { spyBridgeIpc } from '../../../src/testing/spy-bridge-ipc.js';

const ONE = { workspaceId: 'ws', name: 'NotFound' };

describe('the shared response bridge of the preload', () => {
    it('sends every call to the channel that carries its name', async () => {
        const ipc = spyBridgeIpc();
        const bridge = createResponseBridge(createBridgeCall(ipc));

        await bridge.create(ONE);
        await bridge.read(ONE);
        await bridge.write({ ...ONE, status: '410' });
        await bridge.rename({ ...ONE, to: 'Missing' });
        await bridge.delete(ONE);
        await bridge.uses({ workspaceId: ONE.workspaceId, names: [ONE.name] });
        await bridge.add({ ...ONE, under: 'shop' });
        await bridge.remove({ ...ONE, paths: ['shop/create'] });

        expect(ipc.calls.map(([channel]) => channel)).toEqual([
            CHANNELS.responseCreate,
            CHANNELS.responseRead,
            CHANNELS.responseWrite,
            CHANNELS.responseRename,
            CHANNELS.responseDelete,
            CHANNELS.responseUses,
            CHANNELS.responseAdd,
            CHANNELS.responseRemove,
        ]);
    });
});
