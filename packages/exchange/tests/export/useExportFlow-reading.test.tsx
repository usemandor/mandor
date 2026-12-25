import type { InteropScope, OutlineNode } from '@mandor/interop-core';
import { failure, success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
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

function outlineOf(name: string) {
    return success({ name, nodes: NODES });
}

beforeEach(() => {
    shellStore.getState().setActiveWorkspace('personal');
    vi.spyOn(bridge.export, 'outline').mockResolvedValue(
        success({ name: 'Pasarela', nodes: NODES }),
    );
});

describe('useExportFlow while it reads', () => {
    it('keeps what was unmarked through a format and back', async () => {
        const write = vi.spyOn(bridge.export, 'write').mockResolvedValue(success({ path: null }));
        const { result } = mountFlow();

        await act(async () => {
            await result.current.load();
        });
        act(() => {
            result.current.choose(new Set());
        });
        await act(async () => {
            await result.current.setFormat('openapi');
        });
        await act(async () => {
            await result.current.setFormat('asyncapi');
        });

        expect(result.current.chosen.size).toBe(0);
        expect(write).not.toHaveBeenCalledWith(expect.objectContaining({ format: 'openapi' }));
    });

    it('takes the answer of the last format asked, however late an earlier one comes', async () => {
        const { result } = mountFlow();

        await act(async () => {
            await result.current.load();
        });

        const slow = Promise.withResolvers<ReturnType<typeof outlineOf>>();

        vi.spyOn(bridge.export, 'outline')
            .mockReturnValueOnce(slow.promise)
            .mockResolvedValue(outlineOf('Last'));

        await act(async () => {
            const first = result.current.setFormat('openapi');
            const second = result.current.setFormat('asyncapi');

            await second;
            slow.resolve(outlineOf('Stale'));
            await first;
        });

        expect(result.current.top.label).toBe('Last');
        expect(result.current.format).toBe('asyncapi');
    });

    it('closes when the first read fails', async () => {
        const onClose = vi.fn();

        vi.spyOn(bridge.export, 'outline').mockResolvedValue(failure('unknown', 'no'));

        const { result } = mountFlow(onClose);

        await act(async () => {
            await result.current.load();
        });

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('goes back to the format on screen when another one cannot be read, and writes nothing', async () => {
        const onClose = vi.fn();
        const write = vi.spyOn(bridge.export, 'write').mockClear();
        const { result } = mountFlow(onClose);

        await act(async () => {
            await result.current.load();
        });
        vi.spyOn(bridge.export, 'outline').mockResolvedValue(failure('unknown', 'no'));

        let reading: Promise<void> = Promise.resolve();

        act(() => {
            reading = result.current.setFormat('openapi');
        });
        act(() => {
            result.current.save();
        });
        await act(async () => {
            await reading;
        });

        expect(result.current.format).toBe('asyncapi');
        expect(result.current.top.label).toBe('Pasarela');
        expect(result.current.writing).toBe(false);
        expect(write).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('waits for the tree it was asked for, and writes what is marked in it', async () => {
        const write = vi.spyOn(bridge.export, 'write').mockResolvedValue(success({ path: null }));

        write.mockClear();

        const { result } = mountFlow();
        let loading: Promise<void> = Promise.resolve();

        act(() => {
            loading = result.current.load();
        });
        act(() => {
            result.current.save();
        });

        expect(result.current.writing).toBe(true);
        expect(write).not.toHaveBeenCalled();

        await act(async () => {
            await loading;
        });

        expect(write).toHaveBeenCalledWith(
            expect.objectContaining({ chosen: ['collection/0/item/0'] }),
        );
        expect(result.current.writing).toBe(false);
    });
});
