import { ExportWorkspaceItem } from '@mandor/exchange';
import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { Button, Menu, MenuContent, MenuTrigger } from '@mandor/ui';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SyncWorkspaceExportAction } from '../../../src/renderer/app/SyncWorkspaceExportAction.js';

import { AppProviders } from '../support/app-providers.js';

/** The line that rings for the export, beside what the app mounts to answer it. */
function mount(): void {
    render(
        <>
            <Menu>
                <MenuTrigger>
                    <Button>Options</Button>
                </MenuTrigger>
                <MenuContent>
                    <ExportWorkspaceItem />
                </MenuContent>
            </Menu>
            <SyncWorkspaceExportAction />
        </>,
        { wrapper: AppProviders },
    );
}

/** Synchronous: what the export reads answers after this, inside the wait that follows. */
function chooseExport(): void {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Options' }), {
        button: 0,
        ctrlKey: false,
    });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Export' }));
}

describe('the export of a workspace in Sync (the line of the menu of the open one)', () => {
    beforeEach(() => {
        shellStore.getState().reset();
        shellStore.getState().setActiveWorkspace('personal');
        vi.spyOn(bridge.export, 'outline').mockResolvedValue(
            success({ name: 'Personal', nodes: [] }),
        );
    });

    it('reads the open workspace whole as a Mandor file and names the format in the dialog', async () => {
        mount();

        chooseExport();

        await waitFor(() => {
            expect(bridge.export.outline).toHaveBeenCalledWith({
                workspaceId: 'personal',
                format: 'mandor',
                scope: 'workspace',
            });
        });
        expect(await screen.findByRole('button', { name: 'Format: Mandor' })).toBeVisible();
    });

    it.each([
        ['Postman', 'postman'],
        ['Insomnia', 'insomnia'],
        ['Bruno', 'bruno'],
    ])('reads the workspace again as %s when the user picks it', async (label, format) => {
        mount();

        chooseExport();
        fireEvent.pointerDown(await screen.findByRole('button', { name: 'Format: Mandor' }), {
            button: 0,
            ctrlKey: false,
        });
        fireEvent.click(await screen.findByRole('menuitem', { name: label }));

        await waitFor(() => {
            expect(bridge.export.outline).toHaveBeenLastCalledWith({
                workspaceId: 'personal',
                format,
                scope: 'workspace',
            });
        });
        expect(await screen.findByRole('button', { name: `Format: ${label}` })).toBeVisible();
    });
});
