import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createBridgeCall } from '../../../src/preload/bridge-call.js';
import { createLimitsBridge } from '../../../src/preload/bridges/limits-bridge.js';
import { spyBridgeIpc } from '../../../src/testing/spy-bridge-ipc.js';

describe('the limits bridge of the preload', () => {
    it('hands the limits to main on their channel', async () => {
        const ipc = spyBridgeIpc();
        const limits = {
            importFileMb: 256,
            importBatchMb: 1024,
            importReadSeconds: 60,
            schemaMb: 16,
            searchFileMb: 1,
            searchResults: 500,
            compareMb: 2,
        };

        await createLimitsBridge(createBridgeCall(ipc)).configure(limits);

        expect(ipc.calls).toEqual([[CHANNELS.limitsConfigure, limits]]);
    });
});
