import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { windowBridge } from '@mandor/ipc/testing';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SchemaImportButton } from '../../../src/components/source/SchemaImportButton.js';

afterEach(cleanup);

function drawImport(workspaceId: string | undefined, onChoose: (id: string) => void): void {
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    <SchemaImportButton onChoose={onChoose} workspaceId={workspaceId} />
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>,
    );
}

describe('importing a schema from where the documentation waits for one', () => {
    it('imports a file into the workspace and has the request read it', async () => {
        const onChoose = vi.fn();
        const imported = vi
            .spyOn(windowBridge().savedGraphqlSchemas, 'import')
            .mockResolvedValue(success({ id: 'billing', name: 'Billing' }));

        drawImport('w1', onChoose);
        fireEvent.click(screen.getByRole('button', { name: 'Import schema…' }));

        await waitFor(() => {
            expect(onChoose).toHaveBeenCalledWith('billing');
        });
        expect(imported).toHaveBeenCalledWith({ workspaceId: 'w1' });
    });

    it('chooses nothing when the person closes the file picker', async () => {
        const onChoose = vi.fn();
        const imported = vi
            .spyOn(windowBridge().savedGraphqlSchemas, 'import')
            .mockResolvedValue(success(null));

        drawImport('w1', onChoose);
        fireEvent.click(screen.getByRole('button', { name: 'Import schema…' }));

        await waitFor(() => {
            expect(imported).toHaveBeenCalledOnce();
        });
        expect(onChoose).not.toHaveBeenCalled();
    });

    it('is not offered to a request outside a workspace, which has nowhere to keep it', () => {
        drawImport(undefined, vi.fn());

        expect(screen.queryByRole('button', { name: 'Import schema…' })).toBeNull();
    });
});
