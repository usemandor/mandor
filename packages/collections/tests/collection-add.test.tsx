import { DocIcon } from '@mandor/icons';
import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { collectionStore, CollectionSidebar, WorkspaceCollection } from '../src/index.js';

import { AppProviders } from './support/app-providers.js';
import { declareItemKind } from './support/declare-item-kind.js';
import { openAlready, openFolders } from './support/open-folders.js';
import { TWO_FOLDERS } from './support/two-folders.js';

const UNREGISTER: (() => void)[] = [];

async function renderTree(): Promise<void> {
    render(
        <>
            <WorkspaceCollection />
            <CollectionSidebar />
        </>,
        { wrapper: AppProviders },
    );

    await screen.findAllByRole('treeitem');
}

function row(name: string): HTMLElement {
    return screen.getByRole('treeitem', { name });
}

/** Radix opens the menu on pointerdown of its trigger, and runs the line on click. */
function openAdd(name: string): void {
    fireEvent.pointerDown(within(row(name)).getByRole('button', { name: 'Add' }), {
        button: 0,
        ctrlKey: false,
    });
}

beforeEach(() => {
    vi.restoreAllMocks();
    collectionStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    openAlready(['envios', 'pedidos']);
    vi.spyOn(bridge.collections, 'tree').mockResolvedValue(success(TWO_FOLDERS));
    UNREGISTER.push(
        declareItemKind({
            id: 'message',
            component: DocIcon,
            newLabel: 'requests:httpRequest',
            transport: 'http',
        }),
    );
});

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();

    for (const unregister of UNREGISTER.splice(0)) {
        unregister();
    }

    collectionStore.getState().reset();
    shellStore.getState().reset();
});

describe('the add of a folder row (CollectionRowAdd, CollectionAddItems, ItemKindItem)', () => {
    it('lists the kinds of the window in their hue, and then a folder', async () => {
        await renderTree();

        openAdd('Pedidos');

        const lines = await screen.findAllByRole('menuitem');

        expect(lines.map((line) => line.textContent)).toEqual(['HTTP request', 'Folder']);
        expect(lines[0]?.querySelector('[data-transport="http"]')).not.toBeNull();
        expect(lines[1]?.querySelector('[data-transport]')).toBeNull();
        expect(screen.getByRole('separator')).toBeInTheDocument();
    });

    it('stands on folders only: an item holds nothing', async () => {
        await renderTree();

        expect(within(row('Pedido creado')).queryByRole('button', { name: 'Add' })).toBeNull();
    });

    it('makes a folder inside, naming it, with the folder open to show it', async () => {
        const create = vi
            .spyOn(bridge.collections, 'create')
            .mockResolvedValue(success('pedidos/new-folder'));

        await renderTree();
        openAdd('Pedidos');
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Folder' }));

        await waitFor(() => {
            expect(create).toHaveBeenCalledWith({
                id: expect.any(String) as string,
                name: 'New folder',
                parent: 'pedidos',
                workspaceId: 'events',
            });
        });
        expect(collectionStore.getState().renaming).toBe(
            `pedidos/${create.mock.calls[0]?.[0].id ?? ''}`,
        );
        expect(openFolders('events')).toContain('pedidos');
    });

    it('makes an item of the kind picked, under the word of the kind', async () => {
        const create = vi
            .spyOn(bridge.collections, 'create')
            .mockResolvedValue(success('pedidos/http-request'));

        await renderTree();
        openAdd('Pedidos');
        fireEvent.click(await screen.findByRole('menuitem', { name: 'HTTP request' }));

        await waitFor(() => {
            expect(create).toHaveBeenCalledWith({
                id: expect.any(String) as string,
                itemKind: 'message',
                name: 'HTTP request',
                parent: 'pedidos',
                workspaceId: 'events',
            });
        });
        expect(collectionStore.getState().renaming).toBeNull();
    });

    it('takes the tab key on the line the keyboard is on, and only there', async () => {
        await renderTree();

        fireEvent.focus(row('Pedidos'));

        for (const button of within(row('Pedidos')).getAllByRole('button')) {
            expect(button).toHaveAttribute('tabindex', '0');
        }

        for (const button of within(row('Envios')).getAllByRole('button')) {
            expect(button).toHaveAttribute('tabindex', '-1');
        }
    });
});
