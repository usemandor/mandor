import type { InteropScope, OutlineNode } from '@mandor/interop-core';
import { success } from '@mandor/ipc';
import { bridge, createPendingWrites, shellStore } from '@mandor/shell';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ExportChoices } from '../../src/export/components/dialog/ExportFormatMenu.js';
import { useExportFlow } from '../../src/export/hooks/useExportFlow.js';

import { AppProviders } from '../support/providers.js';

const NODES: OutlineNode[] = [
    {
        children: [
            { children: [], id: 'collection/0/item/0', kind: 'message', label: 'registrarPedido' },
            {
                children: [],
                id: 'collection/0/item/1',
                kind: 'request',
                label: 'consultarPedido',
                reason: 'messagesNotHttp',
            },
        ],
        id: 'collection/0',
        kind: 'collection',
        label: 'Pedidos',
    },
];

const FORMATS: ExportChoices = [
    { id: 'asyncapi', label: 'AsyncAPI' },
    { id: 'openapi', label: 'OpenAPI' },
];

function mountFlow(onClose: () => void = vi.fn(), scope: InteropScope = 'workspace') {
    return renderHook(() => useExportFlow(onClose, { formats: FORMATS, scope }), {
        wrapper: AppProviders,
    });
}

/** The write goes once the dialog has drawn the press, so the act waits a turn. */
async function press(result: ReturnType<typeof mountFlow>['result']): Promise<void> {
    await act(() => {
        result.current.save();

        return Promise.resolve();
    });
}

beforeEach(() => {
    shellStore.getState().setActiveWorkspace('personal');
    vi.spyOn(bridge.export, 'outline').mockResolvedValue(
        success({ name: 'Pasarela', nodes: NODES }),
    );
});

describe('useExportFlow', () => {
    it('asks main for the outline of the open workspace and marks everything it can write', async () => {
        const { result } = mountFlow();

        await act(async () => {
            await result.current.load();
        });

        expect(bridge.export.outline).toHaveBeenCalledWith({
            workspaceId: 'personal',
            format: 'asyncapi',
            scope: 'workspace',
        });
        expect(result.current.top.label).toBe('Pasarela');
        expect(result.current.top.children.map((node) => node.label)).toEqual(['Pedidos']);
        expect(result.current.chosen.size).toBe(1);
        expect(result.current.reading).toBe(false);
    });

    it('saves what was just typed before it asks main for what there is', async () => {
        const order: string[] = [];
        const writes = createPendingWrites<string, string>((_key, text) => {
            order.push(text);

            return Promise.resolve();
        });

        vi.spyOn(bridge.export, 'outline').mockImplementation(() => {
            order.push('outline');

            return Promise.resolve(success({ name: 'Pasarela', nodes: NODES }));
        });
        writes.schedule('pedidos', 'typed');

        const { result } = mountFlow();

        await act(async () => {
            await result.current.load();
        });

        expect(order).toEqual(['typed', 'outline']);
    });

    it('writes only what is left marked, and closes when the file lands', async () => {
        const onClose = vi.fn();
        const write = vi
            .spyOn(bridge.export, 'write')
            .mockResolvedValue(success({ path: '/tmp/pasarela.yaml' }));
        const { result } = mountFlow(onClose);

        await act(async () => {
            await result.current.load();
        });

        await press(result);

        expect(write).toHaveBeenCalledWith({
            workspaceId: 'personal',
            format: 'asyncapi',
            scope: 'workspace',
            chosen: ['collection/0/item/0'],
        });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('keeps the dialog open when the user closed the dialog of the system', async () => {
        const onClose = vi.fn();

        vi.spyOn(bridge.export, 'write').mockResolvedValue(success({ path: null }));

        const { result } = mountFlow(onClose);

        await act(async () => {
            await result.current.load();
        });

        await press(result);

        expect(onClose).not.toHaveBeenCalled();
        expect(result.current.chosen.size).toBe(1);
    });

    it('writes nothing and closes when the user cleared every mark', async () => {
        // The spy outlives the test that made it: what earlier tests wrote is not this one's.
        const write = vi.spyOn(bridge.export, 'write').mockClear();
        const onClose = vi.fn();
        const { result } = mountFlow(onClose);

        await act(async () => {
            await result.current.load();
        });

        act(() => {
            result.current.choose(new Set());
        });

        await press(result);

        expect(write).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('keeps nothing of what it read once it goes, by what it wrote or by its X', async () => {
        vi.spyOn(bridge.export, 'write').mockResolvedValue(success({ path: '/tmp/pasarela.yaml' }));
        const { result } = mountFlow();

        await act(async () => {
            await result.current.load();
        });
        await press(result);

        expect(result.current.top.children).toEqual([]);

        await act(async () => {
            await result.current.load();
        });

        expect(result.current.top.children).toHaveLength(1);

        act(() => {
            result.current.close();
        });

        expect(result.current.top.children).toEqual([]);
    });

    it('starts on the first format of the app', () => {
        const { result } = mountFlow();

        expect(result.current.format).toBe('asyncapi');
    });

    it('writes the values of the variables once chosen, and starts the next export without', async () => {
        const write = vi.spyOn(bridge.export, 'write').mockResolvedValue(success({ path: null }));
        const { result } = mountFlow();

        await act(async () => {
            await result.current.load();
        });
        act(() => {
            result.current.setResolve(true);
        });
        await press(result);

        expect(write.mock.calls[0]?.[0].variables).toBe('resolve');

        await act(async () => {
            await result.current.load();
        });

        expect(result.current.resolve).toBe(false);
    });

    it('asks for one collection, and writes the same one, when the scope is a collection', async () => {
        const write = vi
            .spyOn(bridge.export, 'write')
            .mockResolvedValue(success({ path: '/tmp/pedidos.yaml' }));
        const { result } = mountFlow(vi.fn(), 'collection');

        await act(async () => {
            await result.current.load('pedidos');
        });

        expect(bridge.export.outline).toHaveBeenLastCalledWith({
            workspaceId: 'personal',
            format: 'asyncapi',
            scope: 'collection',
            collection: 'pedidos',
        });

        await press(result);

        expect(write).toHaveBeenLastCalledWith({
            workspaceId: 'personal',
            format: 'asyncapi',
            scope: 'collection',
            collection: 'pedidos',
            chosen: ['collection/0/item/0'],
        });
    });

    it('offers what a collection takes along in branches, and writes a doc only once it is marked', async () => {
        vi.spyOn(bridge.export, 'outline').mockResolvedValue(
            success({
                name: 'Pedidos',
                nodes: [
                    { children: [], id: 'environment/local', kind: 'environment', label: 'Local' },
                    ...NODES,
                    { children: [], id: 'doc/uso.md', kind: 'doc', label: 'Uso' },
                ],
            }),
        );

        const { result } = mountFlow(vi.fn(), 'collection');

        await act(async () => {
            await result.current.load('pedidos');
        });

        expect(result.current.top.children.map(({ label }) => label)).toEqual([
            'Servers',
            'Documents',
            'registrarPedido',
            'consultarPedido',
        ]);
        expect(result.current.chosen.size).toBe(2);
    });

    it('reads the outline again, on the same collection, when another format is chosen', async () => {
        const { result } = mountFlow(vi.fn(), 'collection');

        await act(async () => {
            await result.current.load('pedidos');
        });

        await act(async () => {
            await result.current.setFormat('openapi');
        });

        expect(result.current.format).toBe('openapi');
        expect(bridge.export.outline).toHaveBeenLastCalledWith({
            workspaceId: 'personal',
            format: 'openapi',
            scope: 'collection',
            collection: 'pedidos',
        });
    });
});
