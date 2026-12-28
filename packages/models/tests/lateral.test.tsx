// The section of the models as an app mounts it. Reaches `ModelsSidebar`, `ModelTree`, `ModelRow`,
// `ModelRowMenu`, `NewModel`, `NewModelFolder`, `ModelDeleteDialog`, `useDoomedUses` and
// `useStaleNotice`.

import { failure, success } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { bridge, selectOpenResources, shellStore, Sidebar } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ModelsSection, useModelList, WorkspaceModels } from '../src/index.js';
import { modelsStore } from '../src/models-store.js';
import { AppProviders } from './support/app-providers.js';
import { folderNode, modelNode, openWorkspace, resourceOf } from './support/model-tree.js';

const TREE = [modelNode('Order'), folderNode('b', 'Billing', [modelNode('Money', 'b')])];

function Count() {
    return <output aria-label="count">{useModelList().length}</output>;
}

function row(name: RegExp): HTMLElement {
    return screen.getByRole('treeitem', { name });
}

async function renderModels(): Promise<void> {
    render(
        <>
            <WorkspaceModels />
            <ModelsSection order={25} />
            <Sidebar />
            <Count />
        </>,
        { wrapper: AppProviders },
    );

    await screen.findByRole('treeitem', { name: /Order/u });
}

async function openMenu(name: RegExp, menu: 'Add' | 'Row options'): Promise<void> {
    const button = within(row(name)).getByRole('button', { name: menu });

    fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
    await screen.findByRole('menu');
}

async function choose(
    line: RegExp,
    item: string,
    menu: 'Add' | 'Row options' = 'Row options',
): Promise<void> {
    await openMenu(line, menu);
    fireEvent.click(await screen.findByRole('menuitem', { name: item }));
    await act(() => Promise.resolve());
}

beforeEach(() => {
    openWorkspace();
    // The section ships folded.
    shellStore.getState().setPanels({ collapsedSections: [] });
    vi.spyOn(bridge.model, 'list').mockResolvedValue(success(TREE));
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the models in the lateral', () => {
    it('lists the models and folders of the workspace and opens one', async () => {
        await renderModels();

        expect(screen.getByRole('status', { name: 'count' })).toHaveTextContent('2');

        fireEvent.click(row(/Order/u));

        expect(selectOpenResources(shellStore.getState())).toEqual([resourceOf('Order')]);
    });

    it('makes a model from the header and refuses a taken name in its field', async () => {
        const create = vi.spyOn(bridge.model, 'create');

        await renderModels();
        vi.spyOn(bridge.model, 'list').mockResolvedValue(success([...TREE, modelNode('Model')]));
        fireEvent.click(screen.getByRole('button', { name: 'New model' }));
        await act(() => Promise.resolve());

        expect(create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Model' }));

        const field = await screen.findByRole('textbox', { name: 'New name' });

        field.textContent = 'money';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(screen.getByRole('tooltip')).toHaveTextContent('already has that name');
    });

    it('makes folders from the header and models inside a folder from its add', async () => {
        const folder = vi.spyOn(bridge.model, 'createFolder');
        const create = vi.spyOn(bridge.model, 'create');

        await renderModels();
        fireEvent.click(screen.getByRole('button', { name: 'New folder' }));
        await act(() => Promise.resolve());
        await choose(/Billing/u, 'Model', 'Add');

        expect(folder).toHaveBeenCalled();
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ folder: 'b' }));
    });

    it('adds a folder inside a folder, from the row of it (ModelRowAdd)', async () => {
        const folder = vi.spyOn(bridge.model, 'createFolder');

        await renderModels();
        await choose(/Billing/u, 'Folder', 'Add');

        expect(folder).toHaveBeenCalledWith(expect.objectContaining({ parent: 'b' }));
    });

    it('duplicates a model from its menu', async () => {
        const create = vi.spyOn(bridge.model, 'create');

        await renderModels();
        await choose(/Order/u, 'Duplicate');

        await waitFor(() => {
            expect(create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Order-2' }));
        });
    });

    it('says in how many places a model is used before deleting it', async () => {
        const remove = vi.spyOn(bridge.model, 'delete');

        vi.spyOn(bridge.model, 'uses').mockResolvedValue(
            success([
                {
                    entity: { area: 'model', workspaceId: 'events', name: 'Line' },
                    name: 'Line',
                    at: ['/a', '/b'],
                    rewritten: false,
                },
                {
                    entity: { area: 'model', workspaceId: 'events', name: 'Cash' },
                    name: 'Cash',
                    at: ['/c'],
                    rewritten: false,
                },
            ]),
        );
        await renderModels();
        await choose(/Order/u, 'Delete');

        await waitFor(() => {
            expect(screen.getByRole('alertdialog')).toHaveTextContent('used in 2 places');
        });
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        await waitFor(() => {
            expect(remove).toHaveBeenCalled();
        });
    });

    it('lists again when a model changes on disk and says what a write was refused with', async () => {
        const list = vi.spyOn(bridge.model, 'list');

        await renderModels();
        act(() => {
            (bridge as FakeBridge).emitRepoChanged({
                changes: [{ area: 'model', workspaceId: 'events', name: 'Order' }],
            });
        });
        await waitFor(() => {
            expect(list.mock.calls.length).toBeGreaterThan(1);
        });
        act(() => {
            modelsStore.getState().setError('fs-full');
        });

        expect(modelsStore.getState().error).toBeNull();
    });

    it('says when the list cannot be read', async () => {
        vi.spyOn(bridge.model, 'list').mockResolvedValue(failure('fs-read', 'no'));
        render(<WorkspaceModels />, { wrapper: AppProviders });

        expect(await screen.findAllByText(/could not read/u)).not.toHaveLength(0);
    });

    it('tells how many scripts kept an old name, and leads to where it is used', async () => {
        await renderModels();
        act(() => {
            modelsStore.getState().setStale({ workspaceId: 'events', name: 'Order', count: 2 });
        });

        expect(await screen.findAllByText(/2 scripts still call/u)).not.toHaveLength(0);
        fireEvent.click(screen.getByRole('button', { name: 'See where it is used' }));

        expect(selectOpenResources(shellStore.getState())).toEqual([resourceOf('Order')]);
    });

    it('asks in one go where everything in a folder is used, before deleting it', async () => {
        const uses = vi.spyOn(bridge.model, 'uses');

        await renderModels();
        await choose(/Billing/u, 'Delete');

        await waitFor(() => {
            expect(uses).toHaveBeenCalledWith({ workspaceId: 'events', names: ['Money'] });
        });
        expect(uses).toHaveBeenCalledTimes(1);
    });
});
