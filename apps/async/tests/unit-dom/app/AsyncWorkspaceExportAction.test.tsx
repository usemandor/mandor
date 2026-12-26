import { ExportWorkspaceItem } from '@mandor/exchange';
import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { Button, Menu, MenuContent, MenuTrigger } from '@mandor/ui';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AsyncWorkspaceExportAction } from '../../../src/renderer/app/AsyncWorkspaceExportAction.js';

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
            <AsyncWorkspaceExportAction />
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

describe('the export of a workspace in Async (the line of the menu of the open one)', () => {
    beforeEach(() => {
        shellStore.getState().reset();
        shellStore.getState().setActiveWorkspace('personal');
        vi.spyOn(bridge.export, 'outline').mockResolvedValue(
            success({ name: 'Personal', nodes: [] }),
        );
    });

    it('reads the open workspace whole as a Mandor file and offers the other formats', async () => {
        mount();

        chooseExport();

        await waitFor(() => {
            expect(bridge.export.outline).toHaveBeenCalledWith({
                workspaceId: 'personal',
                format: 'mandor',
                scope: 'workspace',
            });
        });
        expect(await screen.findByRole('dialog')).toBeVisible();

        fireEvent.pointerDown(await screen.findByRole('button', { name: /^Format:/u }), {
            button: 0,
            ctrlKey: false,
        });

        expect(await screen.findByRole('menuitem', { name: 'Insomnia' })).toBeVisible();
        expect(screen.getByRole('menuitem', { name: 'Bruno' })).toBeVisible();
    });
});
