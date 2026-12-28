import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createBridgeCall } from '../../../src/preload/bridge-call.js';
import { createPinsBridge } from '../../../src/preload/bridges/pins-bridge.js';
import { REFUSED, spyBridgeIpc } from '../../../src/testing/spy-bridge-ipc.js';

describe('the pins bridge of the preload', () => {
    it('reads and writes one line through their channels and hands back what main says', async () => {
        const ipc = spyBridgeIpc();
        const bridge = createPinsBridge(createBridgeCall(ipc));
        const line = { workspaceId: 'ws', area: 'docs' as const, key: 'guias', pinned: false };

        await expect(bridge.load({ workspaceId: 'ws' })).resolves.toEqual(REFUSED);
        await bridge.set(line);

        expect(ipc.calls).toEqual([
            [CHANNELS.pinsLoad, { workspaceId: 'ws' }],
            [CHANNELS.pinSet, line],
        ]);
    });
});
