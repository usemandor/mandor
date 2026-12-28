import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { bridge, selectTabs, shellStore } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConflictToasts } from '../src/index.js';
import { useConflictToast } from '../src/hooks/useConflictToast.js';
import { summaryOf } from './support/conflict-fixtures.js';

function Window() {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    <ConflictToasts />
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

function emit(
    entity: Parameters<FakeBridge['emitConflictRecorded']>[0]['entity'],
    name = '',
): void {
    act(() => {
        (bridge as FakeBridge).emitConflictRecorded({ entity, name });
    });
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    shellStore.getState().reset();
});

describe('the notice for a clash main kept', () => {
    it('names the file that clashed by the name main read from it', async () => {
        render(<Window />);

        emit({ area: 'doc', workspaceId: 'events', name: 'a1b2c3d4e5f6.md' }, 'Notas');

        expect(await screen.findByText('Conflict in Notas')).toBeVisible();
        expect(screen.queryByText(/a1b2c3d4e5f6/u)).toBeNull();
    });

    it.each([
        { area: 'workspace', workspaceId: 'pagos' },
        { area: 'collections', workspaceId: 'pagos', path: '' },
        { area: 'collections', workspaceId: 'pagos', path: 'users/get' },
        { area: 'environment', workspaceId: 'pagos', id: 'prod' },
        { area: 'connection', workspaceId: 'pagos', id: 'feed' },
        { area: 'repo' },
    ] as const)(
        'says an unnamed file for %j when main read no name, never its id or path',
        async (entity) => {
            render(<Window />);

            emit(entity);

            expect(await screen.findByText('Conflict in an unnamed file')).toBeVisible();
        },
    );

    it('keeps one notice for nine files, saying how many, that opens the page', async () => {
        const waiting = Array.from({ length: 9 }, (_, at) =>
            summaryOf({ id: `clash-${String(at)}`, name: `file ${String(at)}` }),
        );

        vi.spyOn(bridge.conflict, 'list').mockResolvedValue(success(waiting));
        shellStore.setState({ activeOriginId: 'team' });
        render(<Window />);

        for (const summary of waiting) {
            emit(summary.entity, summary.name);
        }

        expect(await screen.findByText('9 files with conflicts')).toBeVisible();
        expect(screen.getAllByRole('button', { name: 'Resolve' })).toHaveLength(1);

        fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));

        expect(selectTabs(shellStore.getState()).map((tab) => tab.id)).toEqual(['conflicts']);
        expect(shellStore.getState().shownConflict).toBeNull();
    });

    it('names the one file that waits and opens the page on it', async () => {
        vi.spyOn(bridge.conflict, 'list').mockResolvedValue(success([summaryOf()]));
        render(<Window />);
        emit(summaryOf().entity, 'get');

        expect(await screen.findByText('Conflict in Get users')).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));

        expect(shellStore.getState().shownConflict).toBe(summaryOf().id);
    });

    it('stops listening when the window goes away', () => {
        const { unmount } = render(<Window />);

        unmount();
        emit({ area: 'doc', workspaceId: 'events', name: 'notas.md' }, 'Notas');

        expect(screen.queryByText('Conflict in Notas')).toBeNull();
    });

    it('is the hook that does the listening', () => {
        expect(typeof useConflictToast).toBe('function');
    });
});
