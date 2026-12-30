// The section that holds models and shared responses together, as Request mounts it. Reaches
// `ComponentsSection`, `NewComponent`, `ComponentAddItems`, `RowGlyph`, `ResponseCode` and the
// operations on a response: `components-context`, `create-response`, `duplicate-response`,
// `leaf-kinds`, `response-listing`, `response-resource`, `open-response`, `component-uses` and
// `useCallersChanged`.

import { failure, success } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { bridge, selectOpenResources, shellStore, Sidebar } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ComponentsSection, ModelsSection, WorkspaceModels } from '../src/index.js';
import { modelsStore } from '../src/models-store.js';
import { AppProviders } from './support/app-providers.js';
import {
    folderNode,
    modelNode,
    openWorkspace,
    responseNode,
    responseResourceOf,
} from './support/model-tree.js';

const TREE = [
    modelNode('Order'),
    folderNode('e', 'Errors', [
        responseNode('Denied', '401', 'e'),
        responseNode('Broken', '500', 'e'),
        modelNode('Problem', 'e'),
    ]),
];

function tone(status: string): string {
    return `tone-${status}`;
}

async function renderComponents(): Promise<void> {
    render(
        <>
            <WorkspaceModels />
            <ComponentsSection order={25} statusTone={tone} />
            <Sidebar />
        </>,
        { wrapper: AppProviders },
    );

    await screen.findByRole('treeitem', { name: /Order/u });
}

function row(name: RegExp): HTMLElement {
    return screen.getByRole('treeitem', { name });
}

async function openFolder(): Promise<void> {
    fireEvent.click(row(/Errors/u));
    await screen.findByRole('treeitem', { name: /Denied/u });
}

async function pick(button: HTMLElement, item: string): Promise<void> {
    fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole('menuitem', { name: item }));
    await act(() => Promise.resolve());
}

async function rowMenu(name: RegExp, item: string): Promise<void> {
    await pick(within(row(name)).getByRole('button', { name: 'Row options' }), item);
}

/** The folders have an add of their own; the one of the header is on no line. */
function headerAdd(): HTMLElement {
    const [header] = screen
        .getAllByRole('button', { name: 'Add' })
        .filter((each) => each.closest('[role="treeitem"]') === null);

    if (header === undefined) {
        throw new Error('no add in the header of the section');
    }

    return header;
}

beforeEach(() => {
    openWorkspace();
    shellStore.getState().setPanels({ collapsedSections: [] });
    vi.spyOn(bridge.model, 'list').mockResolvedValue(success(TREE));
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the components in the lateral', () => {
    it('lists responses by their code among the models of the same folders', async () => {
        await renderComponents();
        await openFolder();

        expect(screen.getByRole('button', { name: 'Components' })).toBeVisible();
        expect(within(row(/Denied/u)).getByText('401')).toHaveClass('tone-401');
        expect(row(/Problem/u)).toBeVisible();

        fireEvent.click(row(/Denied/u));

        expect(selectOpenResources(shellStore.getState())).toEqual([responseResourceOf('Denied')]);
    });

    it('offers a model, a response and a folder from the header', async () => {
        const create = vi.spyOn(bridge.response, 'create');

        await renderComponents();
        fireEvent.pointerDown(headerAdd(), {
            button: 0,
            ctrlKey: false,
        });

        const items = await screen.findAllByRole('menuitem');

        expect(items.map((each) => each.textContent)).toEqual(['Model', 'Response', 'Folder']);

        fireEvent.click(screen.getByRole('menuitem', { name: 'Response' }));

        expect(await screen.findByRole('textbox', { name: 'New name' })).toHaveTextContent(
            'Response',
        );
        await waitFor(() => {
            expect(create).toHaveBeenCalledWith(
                expect.objectContaining({ name: 'Response', folder: '', status: '200' }),
            );
        });
        expect(selectOpenResources(shellStore.getState())).toEqual([
            responseResourceOf('Response'),
        ]);
    });

    it('renames a response at once and gives the old name back when disk refuses', async () => {
        const rename = vi
            .spyOn(bridge.response, 'rename')
            .mockResolvedValue(failure('fs-write', 'no'));

        await renderComponents();
        await openFolder();
        await rowMenu(/Denied/u, 'Rename');

        const field = screen.getByRole('textbox', { name: 'New name' });

        // A model may wear the name a response takes: they are two lists of names.
        field.textContent = 'Order';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        // At once: its row wears the name, its code before it, while disk has not answered.
        const renamed = screen
            .getAllByRole('treeitem', { name: /Order/u })
            .filter((each) => within(each).queryByText('401') !== null);

        expect(renamed).toHaveLength(1);
        await waitFor(() => {
            expect(rename).toHaveBeenCalledWith({
                workspaceId: 'events',
                name: 'Denied',
                to: 'Order',
            });
        });
        expect(await screen.findByRole('treeitem', { name: /Denied/u })).toBeVisible();
    });

    it('refuses in the field the name of another response', async () => {
        await renderComponents();
        await openFolder();
        await rowMenu(/Denied/u, 'Rename');

        const field = screen.getByRole('textbox', { name: 'New name' });

        field.textContent = 'broken';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(screen.getByRole('tooltip')).toHaveTextContent('A response already has that name');
    });

    it('duplicates a response under a free name with what it answers', async () => {
        vi.spyOn(bridge.response, 'read').mockResolvedValue(
            success({
                name: 'Denied',
                folder: 'e',
                status: '401',
                contentType: 'text/plain',
                body: 'no',
            }),
        );
        const create = vi.spyOn(bridge.response, 'create');

        await renderComponents();
        await openFolder();
        await rowMenu(/Denied/u, 'Duplicate');

        await waitFor(() => {
            expect(create).toHaveBeenCalledWith({
                workspaceId: 'events',
                name: 'Denied-2',
                folder: 'e',
                status: '401',
                contentType: 'text/plain',
                body: 'no',
            });
        });
    });

    it('counts the responses of a folder to delete and the requests that call them', async () => {
        const place = (path: string) => ({
            name: path,
            entity: { area: 'collections' as const, workspaceId: 'events', path },
            at: ['/examples/0/$ref'],
            rewritten: false,
        });

        const uses = vi
            .spyOn(bridge.response, 'uses')
            .mockResolvedValue(success([place('a.yaml'), place('b.yaml')]));
        const remove = vi.spyOn(bridge.model, 'deleteFolder');

        await renderComponents();
        await rowMenu(/Errors/u, 'Delete');

        const dialog = await screen.findByRole('alertdialog');

        expect(dialog).toHaveTextContent('1 model and 2 responses');
        await waitFor(() => {
            expect(dialog).toHaveTextContent('2 places');
        });
        // One ask for all of them: each would read every request of the workspace.
        expect(uses.mock.calls).toEqual([[{ workspaceId: 'events', names: ['Denied', 'Broken'] }]]);

        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

        await waitFor(() => {
            expect(remove).toHaveBeenCalledWith({ workspaceId: 'events', folder: 'e' });
        });
    });

    /** An addition taken back is off the tree before it is off the disk the count reads. */
    it('counts again when a request stops calling them with the question open', async () => {
        const place = {
            name: 'Pay',
            entity: { area: 'collections' as const, workspaceId: 'events', path: 'pay' },
            at: ['examples/Denied'],
            rewritten: true,
        };

        vi.spyOn(bridge.response, 'uses')
            .mockResolvedValueOnce(success([place]))
            .mockResolvedValue(success([]));
        await renderComponents();
        await rowMenu(/Errors/u, 'Delete');

        const dialog = await screen.findByRole('alertdialog');

        await waitFor(() => {
            expect(dialog).toHaveTextContent('1 place');
        });
        act(() => {
            (bridge as FakeBridge).emitRepoChanged({
                changes: [{ area: 'collections', workspaceId: 'events', path: 'pay' }],
            });
        });
        await waitFor(() => {
            expect(dialog).not.toHaveTextContent('place');
        });
    });

    it('deletes one response through its own channel', async () => {
        const remove = vi.spyOn(bridge.response, 'delete');

        await renderComponents();
        await openFolder();
        await rowMenu(/Denied/u, 'Delete');
        fireEvent.click(
            within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }),
        );

        await waitFor(() => {
            expect(remove).toHaveBeenCalledWith({ workspaceId: 'events', name: 'Denied' });
        });
        expect(modelsStore.getState().error).toBeNull();
    });
});

describe('the section of an app with no shared responses', () => {
    it('keeps its name and lists models only', async () => {
        render(
            <>
                <WorkspaceModels />
                <ModelsSection order={25} />
                <Sidebar />
            </>,
            { wrapper: AppProviders },
        );

        fireEvent.click(await screen.findByRole('treeitem', { name: /Errors/u }));

        expect(screen.getByRole('button', { name: 'Models' })).toBeVisible();
        expect(await screen.findByRole('treeitem', { name: /Problem/u })).toBeVisible();
        expect(screen.queryByRole('treeitem', { name: /Denied/u })).toBeNull();
    });
});
