import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createBridgeCall } from '../../../src/preload/bridge-call.js';
import { createExportBridge } from '../../../src/preload/bridges/export-bridge.js';
import { spyBridgeIpc } from '../../../src/testing/spy-bridge-ipc.js';

describe('the export bridge of the preload', () => {
    it('asks main for the outline of a workspace in the format it names', async () => {
        const answer = { ok: true, value: { name: 'Demo', nodes: [] } };
        const ipc = spyBridgeIpc({ [CHANNELS.exportOutline]: answer });
        const input = { workspaceId: 'demo', format: 'fixture', scope: 'workspace' } as const;

        await expect(
            createExportBridge(createBridgeCall(ipc), ipc).outline(input),
        ).resolves.toEqual(answer);
        expect(ipc.calls).toEqual([[CHANNELS.exportOutline, input]]);
    });

    /** `null` is the user closing the dialog: nothing was written, and nothing went wrong. */
    it('writes what was chosen where the dialog answers, and a null path when it was closed', async () => {
        const answer = { ok: true, value: { path: null } };
        const ipc = spyBridgeIpc({ [CHANNELS.exportWrite]: answer });
        const input = {
            workspaceId: 'demo',
            format: 'fixture',
            scope: 'collection' as const,
            collection: 'tienda',
            chosen: ['collection/0'],
        };

        await expect(createExportBridge(createBridgeCall(ipc), ipc).write(input)).resolves.toEqual(
            answer,
        );
        expect(ipc.calls).toEqual([[CHANNELS.exportWrite, input]]);
    });

    /** The answer is validated at this edge; a path that is not a path is not believed. */
    it('refuses an answer that does not match the contract of its channel', async () => {
        const ipc = spyBridgeIpc({ [CHANNELS.exportWrite]: { ok: true, value: { path: 5 } } });
        const bridge = createExportBridge(createBridgeCall(ipc), ipc);

        await expect(
            bridge.write({
                workspaceId: 'demo',
                format: 'fixture',
                scope: 'workspace',
                chosen: ['collection/0'],
            }),
        ).rejects.toThrow();
    });

    it('asks main to stop the write in progress', async () => {
        const ipc = spyBridgeIpc({ [CHANNELS.exportStop]: { ok: true, value: {} } });

        await createExportBridge(createBridgeCall(ipc), ipc).stop();

        expect(ipc.calls).toEqual([[CHANNELS.exportStop, undefined]]);
    });

    it('asks main to let go of what was read, and to write again what failed', async () => {
        const answer = { ok: true, value: { path: null } };
        const ipc = spyBridgeIpc({
            [CHANNELS.exportRelease]: { ok: true, value: {} },
            [CHANNELS.exportRetry]: answer,
        });
        const bridge = createExportBridge(createBridgeCall(ipc), ipc);

        await bridge.release();

        await expect(bridge.retry()).resolves.toEqual(answer);
        expect(ipc.calls).toEqual([
            [CHANNELS.exportRelease, undefined],
            [CHANNELS.exportRetry, undefined],
        ]);
    });

    it('hands over the progress main pushes, until it is unsubscribed', () => {
        const ipc = spyBridgeIpc();
        const seen: unknown[] = [];
        const off = createExportBridge(createBridgeCall(ipc), ipc).onProgress((push) =>
            seen.push(push),
        );
        const push = { documents: [{ name: 'Pagos', state: 'running' }] };

        ipc.emit(CHANNELS.exportProgress, push);
        off();
        ipc.emit(CHANNELS.exportProgress, push);

        expect(seen).toEqual([push]);
    });
});
