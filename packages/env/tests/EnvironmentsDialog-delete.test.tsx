import { MessagesProvider } from '@mandor/i18n';
import { failure, success } from '@mandor/ipc';
import { createEnvironment } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EnvironmentsDialog, envStore } from '../src/index.js';

const AFTER_DEBOUNCE = 1000;
const BASE = { name: 'base', value: '1', enabled: true, secret: false };
const LOCAL = createEnvironment({ id: 'local', name: 'Local', variables: [BASE] });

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

function removeShown(): void {
    fireEvent.click(screen.getByRole('button', { name: 'Delete environment' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
}

beforeEach(() => {
    vi.useFakeTimers();
    envStore.getState().reset();
    envStore.setState({ environments: [LOCAL], onDisk: [LOCAL], readWorkspaceId: 'payments' });
    vi.spyOn(bridge.environment, 'list').mockResolvedValue(success([]));
    vi.spyOn(bridge.environment, 'update').mockResolvedValue(success(LOCAL));
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    envStore.getState().reset();
});

describe('deleting an environment whose last keys have not reached the file', () => {
    it('drops the write, which had nowhere to go', async () => {
        vi.spyOn(bridge.environment, 'delete').mockResolvedValue(success({}));
        open();
        typeFirst('Value', '10');
        removeShown();
        await wait(AFTER_DEBOUNCE);

        expect(bridge.environment.delete).toHaveBeenCalledTimes(1);
        expect(bridge.environment.update).not.toHaveBeenCalled();
    });

    it('keeps the write when the environment could not be deleted', async () => {
        vi.spyOn(bridge.environment, 'delete').mockResolvedValue(failure('fs-write', 'locked'));
        open();
        typeFirst('Value', '10');
        removeShown();
        await wait(AFTER_DEBOUNCE);

        expect(bridge.environment.update).toHaveBeenCalledWith(
            expect.objectContaining({
                changes: { name: 'Local', variables: [{ ...BASE, value: '10' }] },
            }),
        );
    });
});
