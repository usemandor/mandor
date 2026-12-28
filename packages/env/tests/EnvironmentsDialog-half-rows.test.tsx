import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { createEnvironment, type Variable } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EnvironmentsDialog, envStore } from '../src/index.js';

const AFTER_DEBOUNCE = 1000;
const HOST: Variable = { enabled: true, name: 'host', secret: false, value: 'api.test' };
const PORT: Variable = { enabled: true, name: 'port', secret: false, value: '80' };
const TOKEN: Variable = { enabled: true, name: 'token', secret: true, value: '' };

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

function open(variables: Variable[]): void {
    const environment = createEnvironment({ id: 'local', name: 'Local', variables });

    envStore.setState({
        environments: [environment],
        onDisk: [environment],
        readWorkspaceId: 'payments',
    });
    vi.spyOn(bridge.environment, 'list').mockResolvedValue(success([environment]));
    vi.spyOn(bridge.environment, 'update').mockResolvedValue(success(environment));
    render(
        <EnvironmentsDialog
            environmentId="local"
            onOpenChange={vi.fn()}
            open
            workspaceId="payments"
        />,
        { wrapper: Wrapper },
    );
}

function typeAt(label: string, at: number, value: string): void {
    const input = screen.getAllByRole('textbox', { name: label })[at];

    if (input === undefined) {
        throw new Error(`no line ${String(at)} named ${label}`);
    }

    fireEvent.focus(input);
    input.textContent = value;
    fireEvent.input(input);
}

async function settle(): Promise<void> {
    await act(() => vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE));
}

function written(changes: object): object {
    return { workspaceId: 'payments', environmentId: 'local', changes };
}

beforeEach(() => {
    vi.useFakeTimers();
    envStore.getState().reset();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('the environments dialog with something half typed', () => {
    it('writes the other rows while one name cannot be used', async () => {
        open([HOST, PORT]);
        typeAt('Key', 0, 'bad name');
        typeAt('Value', 1, '81');
        await settle();

        expect(bridge.environment.update).toHaveBeenLastCalledWith(
            written({ name: 'Local', variables: [HOST, { ...PORT, value: '81' }] }),
        );
        expect(screen.getAllByRole('textbox', { name: 'Key' })[0]).toHaveTextContent('bad name');
    });

    it('keeps a secret in the file while its name is being typed again', async () => {
        open([TOKEN]);
        typeAt('Key', 0, '');
        await settle();

        expect(bridge.environment.update).toHaveBeenLastCalledWith(
            written({ name: 'Local', variables: [TOKEN] }),
        );
    });

    it('writes the variables and keeps the name while it is empty', async () => {
        open([HOST]);
        typeAt('Environment name', 0, '');
        typeAt('Value', 0, 'otra.test');
        await settle();

        expect(bridge.environment.update).toHaveBeenLastCalledWith(
            written({ variables: [{ ...HOST, value: 'otra.test' }] }),
        );
        expect(screen.getByRole('textbox', { name: 'Environment name' })).toHaveTextContent(/^$/);
    });
});
