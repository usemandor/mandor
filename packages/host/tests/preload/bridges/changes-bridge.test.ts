import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createBridgeCall } from '../../../src/preload/bridge-call.js';
import { createChangesBridge } from '../../../src/preload/bridges/changes-bridge.js';
import { spyBridgeIpc } from '../../../src/testing/spy-bridge-ipc.js';

describe('the history bridge of the preload', () => {
    it('hands each question to main on its channel', async () => {
        const ipc = spyBridgeIpc();
        const changes = createChangesBridge(createBridgeCall(ipc), ipc);
        const one = { id: 'local', change: 'a'.repeat(40) };
        const page = { id: 'local', show: 'all' as const, query: '', limit: 20 };
        const things = [{ area: 'workspace' as const, workspaceId: 'shop' }];

        await changes.list(page);
        await changes.read(one);
        await changes.diff({ ...one, file: 0, view: 'parts' });
        await changes.undo(one);
        await changes.restore({ things });
        await changes.pending({ id: 'local' });

        expect(ipc.calls).toEqual([
            [CHANNELS.changesList, page],
            [CHANNELS.changesRead, one],
            [CHANNELS.changesDiff, { ...one, file: 0, view: 'parts' }],
            [CHANNELS.changesUndo, one],
            [CHANNELS.changesRestore, { things }],
            [CHANNELS.changesPending, { id: 'local' }],
        ]);
    });

    it('tells the window the history moved until it stops listening', () => {
        const ipc = spyBridgeIpc();
        const changes = createChangesBridge(createBridgeCall(ipc), ipc);
        let heard = 0;
        const stop = changes.onMoved(() => {
            heard += 1;
        });

        ipc.emit(CHANNELS.changesMoved, {});
        stop();
        ipc.emit(CHANNELS.changesMoved, {});

        expect(heard).toBe(1);
    });
});
