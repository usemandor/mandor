import { MessagesProvider } from '@mandor/i18n';
import { failure, success } from '@mandor/ipc';
import { ToastProvider, TooltipProvider, type ToastRequest } from '@mandor/ui';
import { act, renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bridge } from '../../src/bridge.js';
import { useDeletedTitle } from '../../src/hooks/useDeletedTitle.js';
import { useGoBack } from '../../src/hooks/useGoBack.js';
import { useUndoToast } from '../../src/hooks/useUndoToast.js';

const THINGS = [{ area: 'workspace' as const, workspaceId: 'shop' }];

let told: ToastRequest[] = [];

function Window({ children }: PropsWithChildren) {
    return (
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <ToastProvider
                    messages={{ close: 'Cerrar aviso', label: 'Aviso', region: 'Avisos' }}
                    onNotify={(request) => {
                        told.push(request);
                    }}
                >
                    {children}
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

/** Raises the notice of a deletion and presses its way back. */
async function undo(): Promise<void> {
    const { result } = renderHook(() => useUndoToast(), { wrapper: Window });

    act(() => {
        result.current({ title: 'Tienda se eliminó', things: THINGS });
    });
    await press(0);
}

/** Presses the action of a notice and lets what it asked for come back. */
async function press(at: number): Promise<void> {
    await act(async () => {
        told[at]?.action?.onSelect();
        await Promise.resolve();
    });
}

afterEach(() => {
    vi.restoreAllMocks();
    told = [];
});

describe('the notice of a deletion', () => {
    it('asks for what was deleted when its way back is taken', async () => {
        const restore = vi.spyOn(bridge.changes, 'restore');

        await undo();

        expect(told[0]).toMatchObject({ title: 'Tienda se eliminó', tone: 'removed' });
        expect(told[0]?.action?.label).toBe('Deshacer');
        expect(restore).toHaveBeenCalledWith({ things: THINGS, rename: false });
        expect(told).toHaveLength(1);
    });

    it('offers another name when somebody else has it now', async () => {
        const restore = vi
            .spyOn(bridge.changes, 'restore')
            .mockResolvedValue(
                success({ status: 'blocked', blocks: [{ reason: 'name-taken', name: 'Tienda' }] }),
            );

        await undo();

        expect(told[1]).toMatchObject({
            title: 'No se pudo restaurar',
            detail: 'Ya hay otro elemento llamado Tienda.',
        });
        await press(1);
        expect(restore).toHaveBeenLastCalledWith({ things: THINGS, rename: true });
    });

    it('names what stayed out because its secrets cannot be told apart', async () => {
        vi.spyOn(bridge.changes, 'restore').mockResolvedValue(
            success({ status: 'done', left: ['QA copia'] }),
        );

        await undo();

        expect(told[1]).toMatchObject({ title: 'No volvió QA copia', tone: 'warning' });
        expect(told[1]?.detail).toContain('valores secretos');
    });

    it('says why without another way when the reason is another', async () => {
        vi.spyOn(bridge.changes, 'restore').mockResolvedValue(
            success({ status: 'blocked', blocks: [{ reason: 'in-conflict', name: 'QA' }] }),
        );

        await undo();

        expect(told[1]).toMatchObject({ detail: 'QA tiene un conflicto por resolver.' });
        expect(told[1]?.action).toBeUndefined();
    });

    it('tells a refusal as any other failure', async () => {
        vi.spyOn(bridge.changes, 'restore').mockResolvedValue(failure('fs-read', 'x'));

        await undo();

        expect(told[1]).toMatchObject({ tone: 'error' });
    });

    it('tells whoever asked whether anything came back', async () => {
        const settled = vi.fn();
        const { result } = renderHook(() => useGoBack(), { wrapper: Window });

        await act(async () => {
            result.current({
                ask: () => bridge.changes.undo({ id: 'local', change: 'a'.repeat(40) }),
                onSettled: settled,
            });
            await Promise.resolve();
        });

        expect(settled).toHaveBeenCalledExactlyOnceWith(true);
    });

    it('names one thing and counts several', () => {
        const { result } = renderHook(() => useDeletedTitle(), { wrapper: Window });

        expect(result.current(['Pagos'])).toBe('Pagos se eliminó');
        expect(result.current(['a', 'b', 'c'])).toBe('3 elementos se eliminaron');
    });
});
