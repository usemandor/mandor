import { MessagesProvider } from '@mandor/i18n';
import { failure, success } from '@mandor/ipc';
import { createEnvironment, type Environment } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EnvironmentsDialog, envStore } from '../src/index.js';
import { GLOBALS_ROW } from '../src/lib/globals-row.js';

const AFTER_DEBOUNCE = 1000;
const BASE = { name: 'base', value: '1', enabled: true, secret: false };
const BROUGHT = { name: 'brought', value: '2', enabled: true, secret: false };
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

function open(environmentId: string): void {
    render(
        <EnvironmentsDialog
            environmentId={environmentId}
            onOpenChange={vi.fn()}
            open
            workspaceId="payments"
        />,
        { wrapper: Wrapper },
    );
}

/** The first line with that label is the one of the variable already there. */
function typeFirst(label: string, value: string): void {
    const input = screen.getAllByRole('textbox', { name: label })[0];

    if (input === undefined) {
        throw new Error(`no line named ${label}`);
    }

    input.textContent = value;
    fireEvent.input(input);
}

async function calm(): Promise<void> {
    await act(() => vi.advanceTimersByTimeAsync(AFTER_DEBOUNCE));
}

/** What a colleague added reaches the store while the dialog stays open. */
function arrive(change: Partial<ReturnType<typeof envStore.getState>>): void {
    act(() => {
        envStore.setState(change);
    });
}

function updateAnswers(): void {
    vi.spyOn(bridge.environment, 'update').mockImplementation(({ changes }) =>
        Promise.resolve(
            success(createEnvironment({ ...LOCAL, variables: changes.variables ?? [] })),
        ),
    );
}

beforeEach(() => {
    vi.useFakeTimers();
    envStore.getState().reset();
    envStore.setState({
        environments: [LOCAL],
        onDisk: [LOCAL],
        globals: [BASE],
        readWorkspaceId: 'payments',
    });
    vi.spyOn(bridge.environment, 'list').mockResolvedValue(success([LOCAL]));
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    envStore.getState().reset();
});

describe('what arrives from outside while the environments dialog is open', () => {
    it('is on screen and survives the next key once the last write arrived', async () => {
        const arrived: Environment = { ...LOCAL, variables: [{ ...BASE, value: '10' }, BROUGHT] };

        updateAnswers();
        open('local');
        typeFirst('Value', '10');
        await calm();
        arrive({ environments: [arrived], onDisk: [arrived] });

        expect(screen.getAllByRole('textbox', { name: 'Key' })[1]).toHaveTextContent('brought');

        typeFirst('Value', '100');
        await calm();

        expect(bridge.environment.update).toHaveBeenLastCalledWith(
            expect.objectContaining({
                changes: { name: 'Local', variables: [{ ...BASE, value: '100' }, BROUGHT] },
            }),
        );
    });

    it('does the same for the globals', async () => {
        const write = vi.spyOn(bridge.globals, 'write');

        open(GLOBALS_ROW);
        typeFirst('Value', '10');
        await calm();
        arrive({ globals: [{ ...BASE, value: '10' }, BROUGHT] });
        typeFirst('Value', '100');
        await calm();

        expect(write).toHaveBeenLastCalledWith({
            globals: { variables: [{ ...BASE, value: '100' }, BROUGHT] },
        });
    });

    it('keeps on screen what was typed while its write is on the way', async () => {
        const gate = Promise.withResolvers<undefined>();

        vi.spyOn(bridge.environment, 'update').mockImplementation(async ({ changes }) => {
            await gate.promise;

            return success(createEnvironment({ ...LOCAL, variables: changes.variables ?? [] }));
        });
        open('local');
        typeFirst('Value', '10');
        await calm();
        typeFirst('Value', '100');
        await act(async () => {
            gate.resolve(undefined);
            await gate.promise;
        });

        expect(screen.getAllByRole('textbox', { name: 'Value' })[0]).toHaveTextContent('100');
        await calm();
    });

    it('keeps on screen what a refused write could not save', async () => {
        vi.spyOn(bridge.environment, 'update').mockResolvedValue(failure('fs-write', 'full'));
        open('local');
        typeFirst('Value', '10');
        await calm();

        expect(screen.getAllByRole('textbox', { name: 'Value' })[0]).toHaveTextContent('10');
    });

    it('keeps a line that cannot be saved yet', async () => {
        updateAnswers();
        open('local');

        const values = screen.getAllByRole('textbox', { name: 'Value' });
        const last = values.at(-1);

        if (last === undefined) {
            throw new Error('no empty line');
        }

        last.textContent = 'nameless';
        fireEvent.input(last);
        await calm();

        expect(screen.getAllByRole('textbox', { name: 'Value' })[1]).toHaveTextContent('nameless');
    });
});
