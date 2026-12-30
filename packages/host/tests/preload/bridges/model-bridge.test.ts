import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createBridgeCall } from '../../../src/preload/bridge-call.js';
import { createModelBridge } from '../../../src/preload/bridges/model-bridge.js';
import { REFUSED, spyBridgeIpc } from '../../../src/testing/spy-bridge-ipc.js';

const WS = { workspaceId: 'ws' };
const ORDER = { ...WS, name: 'Order' };

describe('the model bridge of the preload', () => {
    it('sends every call to the channel that carries its name', async () => {
        const ipc = spyBridgeIpc();
        const bridge = createModelBridge(createBridgeCall(ipc));

        await bridge.list(WS);
        await bridge.schemas(WS);
        await bridge.create(ORDER);
        await bridge.read(ORDER);
        await bridge.write({ ...ORDER, schema: '{}' });
        await bridge.revert(ORDER);
        await bridge.uses({ ...WS, names: ['Order'] });
        await bridge.rename({ ...ORDER, to: 'Purchase' });
        await bridge.delete(ORDER);
        await bridge.createFolder({ ...WS, parent: '', id: 'sales', name: 'Sales' });
        await bridge.renameFolder({ ...WS, folder: 'sales', name: 'Buys' });
        await bridge.move({ ...WS, from: 'Order.model.yaml', parent: 'sales', before: null });
        await bridge.deleteFolder({ ...WS, folder: 'sales' });

        expect(ipc.calls.map(([channel]) => channel)).toEqual([
            CHANNELS.modelList,
            CHANNELS.modelSchemas,
            CHANNELS.modelCreate,
            CHANNELS.modelRead,
            CHANNELS.modelWrite,
            CHANNELS.modelRevert,
            CHANNELS.modelUses,
            CHANNELS.modelRename,
            CHANNELS.modelDelete,
            CHANNELS.modelCreateFolder,
            CHANNELS.modelRenameFolder,
            CHANNELS.modelMove,
            CHANNELS.modelDeleteFolder,
        ]);
        expect(ipc.calls[7]).toEqual([CHANNELS.modelRename, { ...ORDER, to: 'Purchase' }]);
    });

    /** The bridge adds no judgement of its own: the answer of main arrives whole. */
    it('hands back the answer of main untouched', async () => {
        await expect(
            createModelBridge(createBridgeCall(spyBridgeIpc())).read(ORDER),
        ).resolves.toEqual(REFUSED);
    });
});
