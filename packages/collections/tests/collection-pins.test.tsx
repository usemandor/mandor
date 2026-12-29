import { SendIcon } from '@mandor/icons';
import { success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge, shellStore, WorkspacePins } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { collectionStore, CollectionSidebar, WorkspaceCollection } from '../src/index.js';
import { useDrawnCollections } from '../src/hooks/useDrawnCollections.js';
import { drawnCollections, placeDrawnNodes } from '../src/lib/collection-pins.js';

import { AppProviders } from './support/app-providers.js';
import { declareItemKind } from './support/declare-item-kind.js';

/** As the disk has them: Envios stands last and is the one pinned. */
const NODES: CollectionNode[] = ['Pedidos', 'Cobros', 'Envios'].map((name) => ({
    kind: 'collection',
    name,
    path: name.toLowerCase(),
    children: [],
}));

let unregister: () => void = () => undefined;

function Drawn() {
    return (
        <output aria-label="drawn">
            {useDrawnCollections()
                .map((node) => node.name)
                .join(' ')}
        </output>
    );
}

async function renderTree(): Promise<void> {
    render(
        <>
            <WorkspaceCollection />
            <WorkspacePins />
            <CollectionSidebar />
            <Drawn />
        </>,
        { wrapper: AppProviders },
    );

    await screen.findAllByRole('treeitem');
    await act(() => Promise.resolve());
}

function rows(): string[] {
    return screen.getAllByRole('treeitem').map((row) => row.textContent);
}

/** One step of the keyboard on the row of that name. */
async function step(name: RegExp, key: string): Promise<void> {
    const row = screen.getByRole('treeitem', { name });

    await act(() => {
        row.focus();
        fireEvent.keyDown(row, { altKey: true, code: key, key });

        return Promise.resolve();
    });
}

async function openMenu(name: RegExp): Promise<void> {
    const row = screen.getByRole('treeitem', { name });
    const button = within(row).getByRole('button', { name: 'Row options' });

    fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
    await screen.findByRole('menu');
}

beforeEach(() => {
    vi.restoreAllMocks();
    collectionStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    vi.spyOn(bridge.collections, 'tree').mockResolvedValue(success(NODES));
    vi.spyOn(bridge.pins, 'load').mockResolvedValue(
        success({ collections: ['envios'], docs: [], models: [] }),
    );
    unregister = declareItemKind({
        id: 'message',
        component: SendIcon,
        newLabel: 'requests:newRequest',
    });
});

afterEach(() => {
    cleanup();

    unregister();
    shellStore.getState().reset();
});

describe('pinned collections', () => {
    it('are drawn on top and marked, and the rest keep their order', async () => {
        await renderTree();

        expect(rows()).toEqual(['Envios', 'Pedidos', 'Cobros']);
        expect(screen.getByRole('status', { name: 'drawn' })).toHaveTextContent(
            'Envios Pedidos Cobros',
        );
        expect(screen.getAllByRole('img', { name: 'Pinned' })).toHaveLength(1);
        expect(drawnCollections().map((node) => node.path)).toEqual([
            'envios',
            'pedidos',
            'cobros',
        ]);
    });

    it('move to the top in the gesture that pins them', async () => {
        await renderTree();
        await openMenu(/Cobros/u);
        await act(() => {
            fireEvent.click(screen.getByRole('menuitem', { name: 'Pin' }));

            return Promise.resolve();
        });

        // Both on top now, in the order they had by hand.
        expect(rows()).toEqual(['Cobros', 'Envios', 'Pedidos']);
        expect(screen.getAllByRole('img', { name: 'Pinned' })).toHaveLength(2);
    });

    it('write nothing when a move would cross to the other group', async () => {
        const reorder = vi.spyOn(bridge.collections, 'reorder').mockResolvedValue(success({}));

        await renderTree();
        await step(/Pedidos/u, 'ArrowUp');

        expect(reorder).not.toHaveBeenCalled();
    });

    it('reorder the rest by the order of the disk', async () => {
        const reorder = vi.spyOn(bridge.collections, 'reorder').mockResolvedValue(success({}));

        await renderTree();
        await step(/Cobros/u, 'ArrowUp');

        expect(reorder).toHaveBeenCalledWith({
            workspaceId: 'events',
            parent: '',
            name: 'cobros',
            before: 'pedidos',
        });
    });

    it('take a drop on the pins to the closest gap of the rest', async () => {
        const reorder = vi.spyOn(bridge.collections, 'reorder').mockResolvedValue(success({}));
        const cobros = NODES[1];

        await renderTree();
        await act(() => {
            placeDrawnNodes('events', cobros === undefined ? [] : [cobros], {
                parent: '',
                before: 'envios',
            });

            return Promise.resolve();
        });

        expect(reorder).toHaveBeenCalledWith(
            expect.objectContaining({ name: 'cobros', before: 'pedidos' }),
        );
    });

    it('are read again once one is deleted, so its pin goes with it', async () => {
        vi.spyOn(bridge.collections, 'delete').mockResolvedValue(success({}));

        await renderTree();

        const read = vi.mocked(bridge.pins.load).mock.calls.length;

        await openMenu(/Envios/u);
        fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
        await act(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

            return Promise.resolve();
        });

        await vi.waitFor(() => {
            expect(vi.mocked(bridge.pins.load).mock.calls.length).toBeGreaterThan(read);
        });
    });
});
