import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { createEnvironment } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EnvironmentsDialog, envStore } from '../src/index.js';

const AFTER_DEBOUNCE = 1000;
/** Less than the pause the write waits for: the person moved on before it left. */
const MID_WRITE = 100;
const BASE = { name: 'base', value: '1', enabled: true, secret: false };
const LOCAL = createEnvironment({ id: 'local', name: 'Local', variables: [BASE] });
const PROD = createEnvironment({ id: 'prod', name: 'Prod', variables: [] });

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

/** The rows the dialog holds while they are written (`useEnvironmentDrafts`). */
function open(): void {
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

/** The first line with that label is the one of the variable already there. */
function firstLine(label: string): HTMLElement {
    const input = screen.getAllByRole('textbox', { name: label })[0];

    if (input === undefined) {
        throw new Error(`no line named ${label}`);
    }

    return input;
}

function typeFirst(label: string, value: string): void {
    const input = firstLine(label);

    input.textContent = value;
    fireEvent.input(input);
}

function wait(milliseconds: number): Promise<void> {
    return act(async () => {
        await vi.advanceTimersByTimeAsync(milliseconds);
    });
}

function select(name: RegExp): void {
    fireEvent.click(screen.getByRole('option', { name }));
}

beforeEach(() => {
    vi.useFakeTimers();
    envStore.getState().reset();
    envStore.setState({
        environments: [LOCAL, PROD],
        onDisk: [LOCAL, PROD],
        globals: [BASE],
        readWorkspaceId: 'payments',
    });
    vi.spyOn(bridge.environment, 'list').mockResolvedValue(success([LOCAL, PROD]));
    vi.spyOn(bridge.environment, 'update').mockResolvedValue(success(LOCAL));
    vi.spyOn(bridge.globals, 'write');
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    envStore.getState().reset();
});

describe('going to another environment before the last keys reach the file', () => {
    it('shows them on the way back, and what is typed next builds on them', async () => {
        open();
        typeFirst('Value', '10');
        await wait(MID_WRITE);
        select(/^Prod/);
        select(/^Local/);

        expect(firstLine('Value')).toHaveTextContent('10');

        typeFirst('Key', 'bases');
        await wait(AFTER_DEBOUNCE);

        expect(bridge.environment.update).toHaveBeenLastCalledWith(
            expect.objectContaining({
                changes: { name: 'Local', variables: [{ ...BASE, name: 'bases', value: '10' }] },
            }),
        );
    });

    it('does the same for the globals', async () => {
        open();
        select(/^Globals/);
        typeFirst('Value', '10');
        await wait(MID_WRITE);
        select(/^Local/);
        select(/^Globals/);

        expect(firstLine('Value')).toHaveTextContent('10');

        typeFirst('Key', 'bases');
        await wait(AFTER_DEBOUNCE);

        expect(bridge.globals.write).toHaveBeenLastCalledWith({
            globals: { variables: [{ ...BASE, name: 'bases', value: '10' }] },
        });
    });
});
