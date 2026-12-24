import { MessagesProvider } from '@mandor/i18n';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { bridge } from '@mandor/shell';
import { NewWorkspaceDialog } from '../src/components/dialog/NewWorkspaceDialog.js';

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

beforeEach(() => {
    vi.restoreAllMocks();
});

describe('the new workspace dialog', () => {
    it('creates only when a name has something to show', async () => {
        const create = vi.spyOn(bridge.workspace, 'create');
        const onCreated = vi.fn();

        render(<NewWorkspaceDialog onClose={vi.fn()} onCreated={onCreated} />, {
            wrapper: Wrapper,
        });

        const field = screen.getByRole('textbox', { name: 'Workspace name' });

        field.textContent = '';
        fireEvent.input(field);
        expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
        field.textContent = 'Events';
        fireEvent.input(field);
        await act(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Create' }));

            return Promise.resolve();
        });

        await vi.waitFor(() => {
            expect(create).toHaveBeenCalledWith({ name: 'Events' });
        });
    });

    it('hands back what main answered and closes through its caller', async () => {
        const onCreated = vi.fn();
        const onClose = vi.fn();

        render(<NewWorkspaceDialog onClose={onClose} onCreated={onCreated} />, {
            wrapper: Wrapper,
        });

        const field = screen.getByRole('textbox', { name: 'Workspace name' });

        field.textContent = 'Events';
        fireEvent.input(field);
        await act(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Create' }));

            return Promise.resolve();
        });

        await vi.waitFor(() => {
            expect(onCreated).toHaveBeenCalledWith(
                expect.objectContaining({ id: 'events', name: 'Events' }),
            );
        });
        expect(onClose).not.toHaveBeenCalled();
    });

    it('creates with Enter in the name, and waits like the button when there is none', async () => {
        const create = vi.spyOn(bridge.workspace, 'create');

        render(<NewWorkspaceDialog onClose={vi.fn()} onCreated={vi.fn()} />, {
            wrapper: Wrapper,
        });

        const field = screen.getByRole('textbox', { name: 'Workspace name' });

        field.textContent = '';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });
        expect(create).not.toHaveBeenCalled();

        field.textContent = 'Events';
        fireEvent.input(field);
        await act(() => {
            fireEvent.keyDown(field, { key: 'Enter' });

            return Promise.resolve();
        });

        expect(create).toHaveBeenCalledExactlyOnceWith({ name: 'Events' });
    });

    /** Every new thing comes named: the name is proposed, selected, and the first key replaces it. */
    it('proposes a name, selected for the first key to replace', async () => {
        render(<NewWorkspaceDialog onClose={vi.fn()} onCreated={vi.fn()} />, {
            wrapper: Wrapper,
        });

        const field = screen.getByRole('textbox', { name: 'Workspace name' });

        expect(field).toHaveTextContent('New workspace');
        expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled();

        field.focus();

        await vi.waitFor(() => {
            expect(window.getSelection()?.toString()).toBe('New workspace');
        });
    });
});
