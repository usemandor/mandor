import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createBridgeCall } from '../../../src/preload/bridge-call.js';
import { createImportBridge } from '../../../src/preload/bridges/import-bridge.js';
import { spyBridgeIpc } from '../../../src/testing/spy-bridge-ipc.js';

function nowhere(): string {
    return '';
}

const ROW = {
    id: 'r1',
    file: 'a.json',
    name: 'a',
    state: 'reading',
    format: null,
    holds: null,
    here: false,
    notes: [],
    written: null,
    problem: null,
    landed: null,
};

describe('the import bridge of the preload', () => {
    it('sends each call of the list of documents to its channel', async () => {
        const ipc = spyBridgeIpc();
        const bridge = createImportBridge(createBridgeCall(ipc), ipc, nowhere);
        const door = { scope: 'workspace' } as const;

        await bridge.add({ door, from: 'folder' });
        await bridge.add({ door, from: [new File(['{}'], 'a.json')] });
        await bridge.start({ documents: [{ id: 'r1', way: 'update' }] });
        await bridge.stop();
        await bridge.retry({ id: 'r1' });
        await bridge.forget({ ids: ['r1'] });
        await bridge.rows();

        expect(ipc.calls).toEqual([
            [CHANNELS.importAdd, { door, from: 'folder' }],
            [CHANNELS.importAdd, { door, from: [{ name: 'a.json', text: '{}' }] }],
            [CHANNELS.importStart, { documents: [{ id: 'r1', way: 'update' }] }],
            [CHANNELS.importStop, undefined],
            [CHANNELS.importRetry, { id: 'r1' }],
            [CHANNELS.importForget, { ids: ['r1'] }],
            [CHANNELS.importRows, undefined],
        ]);
    });

    it('hands over the rows main pushes, and refuses one that names a path', () => {
        const ipc = spyBridgeIpc();
        const seen: unknown[] = [];
        const bridge = createImportBridge(createBridgeCall(ipc), ipc, nowhere);
        const stop = bridge.onRowsChanged((push) => seen.push(push));

        ipc.emit(CHANNELS.importRowsChanged, { rows: [ROW], gone: ['r2'] });

        expect(() => {
            ipc.emit(CHANNELS.importRowsChanged, {
                rows: [{ ...ROW, path: '/a.json' }],
                gone: [],
            });
        }).toThrow();

        stop();

        expect(seen).toEqual([{ rows: [ROW], gone: ['r2'] }]);
    });

    it('sends every call to the channel that carries its name', async () => {
        const ipc = spyBridgeIpc();
        const bridge = createImportBridge(createBridgeCall(ipc), ipc, nowhere);

        await bridge.plan({
            workspaceId: 'pasarela',
            files: [{ path: 'api.yaml', text: 'asyncapi: 3.0.0' }],
            scope: 'workspace',
        });
        await bridge.apply({
            target: { workspaceId: 'pasarela' },
            name: 'Pasarela',
            plan: { identity: null, entries: [] },
        });
        await bridge.pick({ input: 'folder' });
        await bridge.cancel();

        expect(ipc.calls.map(([channel]) => channel)).toEqual([
            CHANNELS.importPlanBuild,
            CHANNELS.importApply,
            CHANNELS.importPick,
            CHANNELS.importCancel,
        ]);
        expect(ipc.calls[2]?.[1]).toEqual({ input: 'folder' });
    });

    it('hands over the progress main pushes, until it is unsubscribed', () => {
        const ipc = spyBridgeIpc();
        const seen: unknown[] = [];
        const stop = createImportBridge(createBridgeCall(ipc), ipc, nowhere).onProgress((push) =>
            seen.push(push),
        );

        ipc.emit(CHANNELS.importProgress, { files: 50 });
        stop();
        ipc.emit(CHANNELS.importProgress, { files: 100 });

        expect(seen).toEqual([{ files: 50 }]);
    });
});
