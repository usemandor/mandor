import { BracesIcon, DocIcon } from '@mandor/icons';
import type { CollectionNode } from '@mandor/schema';
import { selectTabs, shellStore } from '@mandor/shell';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { collectionStore } from '../src/collection-store.js';
import { FolderSection } from '../src/components/folder/FolderSection.js';
import { CollectionRowMenu } from '../src/components/sidebar/CollectionRowMenu.js';

import { AppProviders } from './support/app-providers.js';
import { declareItemKind } from './support/declare-item-kind.js';

const WORKSPACE = 'events';

const FOLDER: CollectionNode = { kind: 'folder', name: 'Pedidos', path: 'pedidos', children: [] };

const ITEM: CollectionNode = {
    kind: 'item',
    itemKind: 'message',
    name: 'Pedido creado',
    path: 'pedidos/pedido-creado',
    tags: [],
};

const UNREGISTER: (() => void)[] = [];

/** Radix opens the menu on pointerdown of its trigger, and runs the line on click. */
function openRowMenu(): void {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Row options' }), {
        button: 0,
        ctrlKey: false,
    });
}

beforeEach(() => {
    vi.restoreAllMocks();
    collectionStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: WORKSPACE });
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

describe('CollectionRowMenu', () => {
    /** Each section the app declared is a line of its own (CollectionSectionLines), which opens the tab on it. */
    it('opens the tab of a folder on the section its line names, with no catch-all line', async () => {
        render(
            <>
                <FolderSection icon={DocIcon} id="docs" label="Docs" />
                <FolderSection icon={BracesIcon} id="variables" label="Variables" />
                <CollectionRowMenu node={FOLDER} workspaceId={WORKSPACE} />
            </>,
            { wrapper: AppProviders },
        );

        openRowMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Variables' }));

        const [opened] = selectTabs(shellStore.getState());

        expect(opened?.resource).toContain('pedidos');
        expect(shellStore.getState().sections[opened?.resource ?? '']).toBe('variables');

        openRowMenu();

        expect(await screen.findByRole('menuitem', { name: 'Docs' })).toBeVisible();
        expect(screen.queryByRole('menuitem', { name: 'Settings' })).toBeNull();
    });

    /** Making has its own add beside this menu, so no line of it makes anything. */
    it('offers no making at all, on a folder', async () => {
        UNREGISTER.push(
            declareItemKind({
                id: 'message',
                component: DocIcon,
                newLabel: 'requests:httpRequest',
            }),
        );
        render(<CollectionRowMenu node={FOLDER} workspaceId={WORKSPACE} />, {
            wrapper: AppProviders,
        });

        openRowMenu();

        expect(await screen.findByRole('menuitem', { name: 'Rename' })).toBeVisible();
        expect(screen.queryByRole('menuitem', { name: 'New folder' })).toBeNull();
        expect(screen.queryByRole('menuitem', { name: 'Folder' })).toBeNull();
        expect(screen.queryByRole('menuitem', { name: 'HTTP request' })).toBeNull();
    });

    it('names the row the one being renamed', async () => {
        render(<CollectionRowMenu node={ITEM} workspaceId={WORKSPACE} />, {
            wrapper: AppProviders,
        });

        openRowMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));

        expect(collectionStore.getState().renaming).toBe(ITEM.path);
    });

    it('asks about the row alone when it is not among what is taken', async () => {
        collectionStore.getState().setSelected(['envios']);
        render(<CollectionRowMenu node={ITEM} workspaceId={WORKSPACE} />, {
            wrapper: AppProviders,
        });

        openRowMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));

        expect(collectionStore.getState().deleting).toEqual([ITEM.path]);
    });

    /** The menu of a taken row speaks for everything taken, as the Delete key does (actedPaths). */
    it('asks about everything taken when the row is among it', async () => {
        collectionStore.getState().setSelected([ITEM.path, 'envios']);
        render(<CollectionRowMenu node={ITEM} workspaceId={WORKSPACE} />, {
            wrapper: AppProviders,
        });

        openRowMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));

        expect(collectionStore.getState().deleting).toEqual([ITEM.path, 'envios']);
    });
});
