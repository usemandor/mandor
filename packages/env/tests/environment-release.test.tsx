import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { createEnvironment, type Environment } from '@mandor/schema';
import { bridge, dropOriginState, shellStore } from '@mandor/shell';
import { TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EnvironmentPicker, envStore } from '../src/index.js';

const local = createEnvironment({ id: 'local', name: 'Local' });
const staging = createEnvironment({ id: 'staging', name: 'Staging' });
const HOST = { name: 'host', value: 'a.test', enabled: true, secret: false };

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>{children}</TooltipProvider>
        </MessagesProvider>
    );
}

function lists(environments: Environment[]) {
    return vi.spyOn(bridge.environment, 'list').mockResolvedValue(success(environments));
}

async function goTo(workspaceId: string | null): Promise<void> {
    await act(() => {
        shellStore.setState({ activeWorkspaceId: workspaceId });

        return Promise.resolve();
    });
}

async function show(): Promise<void> {
    render(<EnvironmentPicker />, { wrapper: Wrapper });
    await act(() => Promise.resolve());
}

beforeEach(() => {
    vi.restoreAllMocks();
    envStore.getState().reset();
    shellStore.getState().reset();
    shellStore.setState({ activeWorkspaceId: 'payments' });
    vi.spyOn(bridge.environment, 'loadActive').mockResolvedValue(success({ payments: 'local' }));
    vi.spyOn(bridge.globals, 'read').mockResolvedValue(success({ variables: [HOST] }));
});

afterEach(() => {
    cleanup();
    envStore.getState().reset();
});

describe('the window once it holds no workspace', () => {
    it('lets go of what was of the workspace and keeps the globals of the origin', async () => {
        lists([local]);
        await show();
        envStore
            .getState()
            .showScriptVariables('payments', 'local', [{ name: 'host', preview: 'b.test' }]);

        await goTo(null);

        expect(envStore.getState().environments).toEqual([]);
        expect(envStore.getState().scriptVariables['payments']).toBeUndefined();
        expect(envStore.getState().globals).toEqual([HOST]);
    });

    it('offers no environment of the one that left, and opens no menu', async () => {
        lists([local]);
        await show();

        await goTo(null);

        const button = screen.getByRole('button', { name: 'Environment: none' });

        fireEvent.pointerDown(button);

        expect(button).toBeDisabled();
        expect(screen.queryByRole('menu')).toBeNull();
    });

    it('offers those of the workspace created next', async () => {
        lists([local]);
        await show();
        await goTo(null);
        lists([staging]);

        await goTo('billing');
        fireEvent.pointerDown(screen.getByRole('button', { name: 'Environment: none' }));

        expect(screen.getByRole('menuitem', { name: 'Staging' })).toBeVisible();
        expect(screen.queryByRole('menuitem', { name: 'Local' })).toBeNull();
    });

    it('keeps nothing of a read still on its way when the origin changes to an empty one', async () => {
        let answer: (environments: Environment[]) => void = () => undefined;

        vi.spyOn(bridge.environment, 'list').mockReturnValue(
            new Promise((resolve) => {
                answer = (environments) => {
                    resolve(success(environments));
                };
            }),
        );
        const loading = envStore.getState().load('payments');

        dropOriginState();
        shellStore.setState({ activeWorkspaceId: null });
        envStore.getState().release();
        answer([local]);
        await loading;

        expect(envStore.getState().environments).toEqual([]);
    });
});
