import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { createEnvironment, type Environment } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { allByPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EnvironmentPicker, envStore, ManagedEnvironments } from '../src/index.js';
import { closeManagedEnvironments, managedEnvironmentsStore } from '../src/managed-environments.js';

const local = createEnvironment({ id: 'local', name: 'Local' });
const staging = createEnvironment({ id: 'staging', name: 'Staging' });

/** What the disk of the workspace holds, as the reads of the picker bring it. */
type Disk = { listed: Environment[]; chosen?: string; byDefault?: string };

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

/** The window mounts the dialog once; the picker only asks for it. The reads land inside act. */
async function show({ listed, chosen, byDefault }: Disk): Promise<void> {
    vi.spyOn(bridge.environment, 'list').mockResolvedValue(success(listed));
    vi.spyOn(bridge.environment, 'loadActive').mockResolvedValue(
        success(chosen === undefined ? {} : { payments: chosen }),
    );
    vi.spyOn(bridge.environment, 'loadDefault').mockResolvedValue(
        success({ environmentId: byDefault ?? null }),
    );
    render(
        <>
            <EnvironmentPicker />
            <ManagedEnvironments />
        </>,
        { wrapper: Wrapper },
    );
    await act(() => Promise.resolve());
}

function openMenu(name: string): void {
    fireEvent.pointerDown(screen.getByRole('button', { name }));
}

/** The lines of the open menu that carry the mark of the one in use. */
function marked(): (string | null)[] {
    return allByPart('menu-item')
        .filter((item) => item.classList.contains('font-semibold'))
        .map((item) => item.textContent);
}

async function choose(name: string): Promise<void> {
    const line = screen.getByRole('menuitem', { name });

    await act(() => {
        fireEvent.click(line);

        return Promise.resolve();
    });
}

function spyOnSave() {
    return vi.spyOn(bridge.environment, 'saveActive').mockResolvedValue(success({}));
}

beforeEach(() => {
    vi.restoreAllMocks();
    envStore.getState().reset();
    closeManagedEnvironments();
    shellStore.getState().reset();
    shellStore.setState({ activeWorkspaceId: 'payments' });
});

afterEach(() => {
    cleanup();
    envStore.getState().reset();
});

describe('the environment picker', () => {
    /** Mandor Realtime reads them nowhere else before a connection is open: none would show. */
    it('brings in the environments of the workspace as soon as the window is on one', async () => {
        await show({ listed: [local] });

        expect(envStore.getState().environments).toEqual([local]);
    });

    it('is only its icon while no environment rules, and says so by name', async () => {
        await show({ listed: [local] });

        const button = screen.getByRole('button', { name: 'Environment: none' });

        expect(button.textContent).toBe('');
    });

    it('names the environment the window chose, and marks it among the options', async () => {
        await show({ listed: [local, staging], chosen: 'staging' });
        openMenu('Staging');

        expect(marked()).toEqual(['Staging']);
    });

    it('writes the chosen environment on the workspace', async () => {
        const save = spyOnSave();

        await show({ listed: [local, staging] });
        openMenu('Environment: none');

        expect(marked()).toEqual(['No environment']);

        await choose('Staging');

        expect(save).toHaveBeenCalledWith({ environmentId: 'staging', workspaceId: 'payments' });
        expect(screen.getByRole('button', { name: 'Staging' })).toBeVisible();
    });

    it('takes the choice away, and goes back to being only its icon', async () => {
        const save = spyOnSave();

        await show({ listed: [local], chosen: 'local' });
        openMenu('Local');
        await choose('No environment');

        expect(save).toHaveBeenCalledWith({ environmentId: null, workspaceId: 'payments' });
        expect(screen.getByRole('button', { name: 'Environment: none' })).toBeVisible();
    });

    it('checks the default of the workspace while nobody chose, and lists it once', async () => {
        await show({ listed: [local, staging], byDefault: 'local' });
        openMenu('Local');

        expect(marked()).toEqual(['Local']);
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
            'Local',
            'Staging',
            'Manage environments',
        ]);
    });

    it('follows the default of the workspace again once it is picked', async () => {
        const save = spyOnSave();

        await show({ listed: [local, staging], byDefault: 'local', chosen: 'staging' });
        openMenu('Staging');

        await choose('Local');

        expect(save).toHaveBeenCalledWith({ environmentId: null, workspaceId: 'payments' });
        expect(screen.getByRole('button', { name: 'Local' })).toBeVisible();
    });

    it('creates an environment in the active workspace when there is none to offer', async () => {
        const create = vi.spyOn(envStore.getState(), 'create').mockResolvedValue(null);

        await show({ listed: [] });
        openMenu('Environment: none');
        await choose('Create environment');

        expect(create).toHaveBeenCalledWith(
            'payments',
            'New environment',
            expect.any(String),
            expect.any(Function),
        );
    });

    it('offers no creation once there is one to choose', async () => {
        await show({ listed: [local] });
        openMenu('Environment: none');

        expect(screen.queryByRole('menuitem', { name: 'Create environment' })).toBeNull();
    });

    it('opens the dialog on the one being created, before main answers', async () => {
        const create = vi
            .spyOn(envStore.getState(), 'create')
            .mockReturnValue(new Promise(() => undefined));

        await show({ listed: [] });
        openMenu('Environment: none');
        await choose('Create environment');

        expect(await screen.findByRole('dialog', { name: 'Environments' })).toBeVisible();
        expect(managedEnvironmentsStore.getState().environmentId).toBe(create.mock.calls[0]?.[2]);
    });

    it('manages the environments in a dialog, opened on the one that rules', async () => {
        await show({ listed: [local, staging], byDefault: 'staging' });
        openMenu('Staging');
        await choose('Manage environments');

        expect(screen.getByRole('dialog', { name: 'Environments' })).toBeVisible();
        expect(managedEnvironmentsStore.getState().environmentId).toBe('staging');
        expect(shellStore.getState().grid).toMatchObject({ kind: 'leaf', tabs: [] });
    });

    it('stands disabled while no workspace is open', async () => {
        shellStore.setState({ activeWorkspaceId: null });
        await show({ listed: [local] });

        expect(screen.getByRole('button', { name: 'Environment: none' })).toBeDisabled();
    });
});
