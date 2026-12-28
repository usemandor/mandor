import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { Button, Menu, MenuContent, MenuTrigger, ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { envStore, WorkspaceAuthDialog, WorkspaceAuthItem } from '../src/index.js';

const AFTER_DEBOUNCE = 400;

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    {children}
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

/** The row menu of the open workspace with its line, and the dialog the app keeps apart. */
function Page() {
    return (
        <>
            <Menu>
                <MenuTrigger>
                    <Button>Options</Button>
                </MenuTrigger>
                <MenuContent>
                    <WorkspaceAuthItem />
                </MenuContent>
            </Menu>
            <WorkspaceAuthDialog placements={['header', 'query', 'cookie']} />
        </>
    );
}

async function openFromMenu(): Promise<void> {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Options' }), {
        button: 0,
        ctrlKey: false,
        pointerType: 'mouse',
    });

    await act(() => vi.advanceTimersByTimeAsync(0));

    fireEvent.click(screen.getByRole('menuitem', { name: 'Authentication' }));

    await act(() => vi.advanceTimersByTimeAsync(50));
}

beforeEach(() => {
    vi.useFakeTimers();
    envStore.getState().reset();
    shellStore.getState().reset();
    shellStore.setState({ activeWorkspaceId: 'payments' });
});

afterEach(() => {
    // The window goes first: resetting state under a mounted tree is an update outside act.
    cleanup();

    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('the auth of the open workspace', () => {
    it('reads nothing and draws nothing until its line rings', () => {
        const read = vi.spyOn(bridge.auth, 'read');

        render(<Page />, { wrapper: Wrapper });

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(read).not.toHaveBeenCalled();
    });

    it('opens from the line of the row menu and gives the focus back to it on close', async () => {
        render(<Page />, { wrapper: Wrapper });

        await openFromMenu();

        const dialog = screen.getByRole('dialog', { name: 'Authentication' });

        expect(dialog).toBeVisible();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));

        await act(() => vi.advanceTimersByTimeAsync(50));

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByRole('button', { name: 'Options' })).toHaveFocus();
    });

    it('writes what the editor changed through the auth of the bridge', async () => {
        const write = vi.spyOn(bridge.auth, 'write').mockResolvedValue(success({}));

        render(<Page />, { wrapper: Wrapper });

        await openFromMenu();

        const dialog = screen.getByRole('dialog', { name: 'Authentication' });

        fireEvent.keyDown(within(dialog).getByRole('combobox', { name: 'Type' }), {
            key: 'ArrowDown',
        });

        await act(() => vi.advanceTimersByTimeAsync(0));

        const listbox = screen.getByRole('listbox');

        fireEvent.click(within(listbox).getByRole('option', { name: 'Basic' }));

        const username = within(dialog).getByRole('textbox', { name: 'Username' });

        username.textContent = 'ana';
        fireEvent.input(username);

        await act(() => vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE));

        expect(write).toHaveBeenCalledWith({
            workspaceId: 'payments',
            auth: { type: 'basic', username: 'ana', password: '' },
        });
    });

    it('declares in the environment in force a name its auth leaves unknown', async () => {
        const update = vi
            .spyOn(bridge.environment, 'update')
            .mockResolvedValue(success({ id: 'dev', name: 'dev', variables: [] }));

        vi.spyOn(bridge.auth, 'read').mockResolvedValue(
            success({ auth: { type: 'basic', username: '{{nobody}}', password: '' } }),
        );
        vi.spyOn(bridge.environment, 'list').mockResolvedValue(
            success([{ id: 'dev', name: 'dev', variables: [] }]),
        );
        vi.spyOn(bridge.environment, 'loadActive').mockResolvedValue(success({ payments: 'dev' }));
        render(<Page />, { wrapper: Wrapper });
        await openFromMenu();

        fireEvent.pointerOver(document.querySelector('[data-variable="nobody"]') ?? document.body);
        await act(() => vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE));
        fireEvent.click(screen.getByRole('button', { name: 'Create it in dev' }));
        await act(() => vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE));

        expect(update).toHaveBeenCalledWith({
            workspaceId: 'payments',
            environmentId: 'dev',
            changes: {
                variables: [{ name: 'nobody', value: '', enabled: true, secret: false }],
            },
        });
    });
});
