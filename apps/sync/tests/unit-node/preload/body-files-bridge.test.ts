import { bridgeKitOf } from '@mandor/host/bridge-kit';
import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createBodyFilesBridge } from '../../../src/preload/body-files-bridge.js';
import { spyBridgeIpc } from '@mandor/host/testing/bridge';

const PLACE = { workspaceId: 'demo', itemPath: null };

describe('the bridge of the files of a body', () => {
    it('picks, forgets and looks through the channels that own them', async () => {
        const ipc = spyBridgeIpc({
            [CHANNELS.bodyFilesPick]: { ok: true, value: { files: [{ id: 'a', name: 'a.txt' }] } },
            [CHANNELS.bodyFilesForget]: { ok: true, value: {} },
            [CHANNELS.bodyFilesCheck]: { ok: true, value: { chosen: [], absent: [] } },
        });
        const bridge = createBodyFilesBridge(bridgeKitOf(ipc));

        await bridge.pick({ ...PLACE, multiple: true });
        await bridge.forget({ ...PLACE, id: 'a' });
        await bridge.check({ ...PLACE, ids: ['a'], paths: [] });

        expect(ipc.calls.map(([channel]) => channel)).toEqual([
            CHANNELS.bodyFilesPick,
            CHANNELS.bodyFilesForget,
            CHANNELS.bodyFilesCheck,
        ]);
    });

    it('throws on an answer that carries where a file is', async () => {
        const ipc = spyBridgeIpc({
            [CHANNELS.bodyFilesPick]: {
                ok: true,
                value: { files: [{ id: 'a', name: 'a.txt', path: '/home/x/a.txt' }] },
            },
        });
        const bridge = createBodyFilesBridge(bridgeKitOf(ipc));

        await expect(bridge.pick({ ...PLACE, multiple: false })).rejects.toThrow();
    });
});
