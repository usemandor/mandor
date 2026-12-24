import { MessagesProvider } from '@mandor/i18n';
import { bridge, pageViewStore, setPageShape, setWorkspaceOrder, shellStore } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WorkspacePanel, workspacesStore } from '../src/index.js';

const ORIGIN = 'local';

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

function typeName(value: string): void {
    const name = screen.getByRole('textbox', { name: 'Workspace name' });

    name.textContent = value;
    fireEvent.input(name);
}

/** The first of the buttons that share a name — the panel and its empty state offer the same doors. */
function firstButton(name: string): HTMLElement {
    const [button] = screen.getAllByRole('button', { name });

    expect(button).toBeDefined();

    if (button === undefined) {
        throw new Error(`no button answers to ${name}`);
    }

    return button;
}

function seed(...names: string[]): void {
    workspacesStore.getState().setWorkspaces(
        names.map((name) => ({
            id: name.toLowerCase(),
            kind: 'async',
            name,
            contents: null,
            modifiedAt: null,
        })),
    );
}

function listedNames(): (string | null)[] {
    return screen
        .queryAllByRole('listitem')
        .map((entry) => entry.querySelector('[data-part="entry-name"]')?.textContent ?? null);
}

function filterBy(text: string): void {
    const field = screen.getByRole('searchbox', { name: 'Filter' });

    field.textContent = text;
    fireEvent.input(field);
}

function openMenuOf(name: string): void {
    const entry = screen.getByRole('listitem', { name });

    fireEvent.pointerDown(within(entry).getByRole('button', { name: 'Workspace options' }), {
        button: 0,
        ctrlKey: false,
        pointerType: 'mouse',
    });
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: ORIGIN, name: 'Local', kind: 'local' }]);
    workspacesStore.getState().reset();
    pageViewStore.setState(pageViewStore.getInitialState());
    window.localStorage.clear();
    // The page reads the list again as it is shown: here what the store holds is what there is.
    vi.spyOn(bridge.workspace, 'list').mockReturnValue(new Promise(() => undefined));
});

describe('the workspace panel', () => {
    it('lists the workspaces of the active origin and counts them', () => {
        shellStore.setState({ activeOriginId: ORIGIN });
        seed('Events');

        render(<WorkspacePanel />, { wrapper: Wrapper });

        expect(screen.getByRole('listitem', { name: 'Events' })).toBeVisible();
        expect(screen.getByRole('status')).toHaveTextContent('1 workspace in Local');
    });

    it('reads the workspaces again as it is shown', () => {
        render(<WorkspacePanel />, { wrapper: Wrapper });

        expect(bridge.workspace.list).toHaveBeenCalledTimes(1);
    });

    /** While one origin is being swapped for another there is none, and these are not ours. */
    it('offers the empty state while no origin is active', () => {
        workspacesStore
            .getState()
            .setWorkspaces([
                { id: 'events', kind: 'async', name: 'Events', contents: null, modifiedAt: null },
            ]);

        render(<WorkspacePanel />, { wrapper: Wrapper });

        expect(screen.getByText('No workspaces')).toBeVisible();
        expect(screen.queryByRole('listitem', { name: 'Events' })).toBeNull();
    });

    it('creates a workspace from the dialog and makes it the open one', async () => {
        const create = vi.spyOn(bridge.workspace, 'create');

        shellStore.setState({ activeOriginId: ORIGIN });
        render(<WorkspacePanel />, { wrapper: Wrapper });
        // The empty state offers the same door; the one in the band comes first.
        fireEvent.click(firstButton('New workspace'));
        typeName('Events');
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));

        await waitFor(() => {
            expect(create).toHaveBeenCalledWith({ name: 'Events' });
        });
        expect(workspacesStore.getState().workspaces).toEqual([
            expect.objectContaining({ id: 'events', name: 'Events' }),
        ]);
        expect(shellStore.getState().activeWorkspaceId).toBe('events');
    });

    /** Without an origin there is nowhere to write, so the way in waits for one. */
    it('cannot open the creation dialog with no origin active', () => {
        render(<WorkspacePanel />, { wrapper: Wrapper });

        for (const button of screen.getAllByRole('button', { name: 'New workspace' })) {
            expect(button).toBeDisabled();
        }
    });
});

describe('opening from the workspace panel', () => {
    it('opens another workspace from its button and moves the mark to it', () => {
        shellStore.setState({ activeOriginId: ORIGIN });
        shellStore.getState().setActiveWorkspace('orders');
        seed('Events', 'Orders');
        render(<WorkspacePanel />, { wrapper: Wrapper });

        fireEvent.click(screen.getByRole('button', { name: 'Open' }));

        expect(shellStore.getState().activeWorkspaceId).toBe('events');
        expect(screen.getByRole('listitem', { name: 'Events' })).toHaveTextContent('Opened');
        expect(screen.getByRole('button', { name: 'Open' })).toHaveAccessibleDescription('Orders');
    });
});

describe('narrowing and ordering the workspaces', () => {
    beforeEach(() => {
        shellStore.setState({ activeOriginId: ORIGIN });
        seed('Orders', 'Events', 'Billing');
        render(<WorkspacePanel />, { wrapper: Wrapper });
    });

    it('leaves the ones whose name holds what is typed, and counts them of all', () => {
        filterBy('ER');

        expect(listedNames()).toEqual(['Orders']);
        expect(screen.getByRole('status')).toHaveTextContent('1 of 3 workspaces in Local');
    });

    it('says when none does, and clears the filter from there', () => {
        filterBy('nothing');

        expect(screen.getByRole('status')).toHaveTextContent('No workspace matches the filter');

        fireEvent.click(screen.getByRole('button', { name: 'Clear the filter' }));

        expect(listedNames()).toHaveLength(3);
        expect(screen.getByRole('searchbox', { name: 'Filter' })).toHaveTextContent('');
    });

    it('lists them in the order chosen', () => {
        act(() => {
            setWorkspaceOrder('name');
        });

        expect(listedNames()).toEqual(['Billing', 'Events', 'Orders']);
        expect(screen.getByRole('combobox', { name: 'Sort' })).toHaveTextContent('By name');
    });

    it('shows them as cards, with the same things to do', () => {
        fireEvent.click(screen.getByRole('button', { name: 'Show as grid' }));

        expect(pageViewStore.getState().shapes.workspaces).toBe('grid');
        expect(screen.getAllByRole('listitem')).toHaveLength(3);
        expect(screen.getAllByRole('button', { name: 'Open' })).toHaveLength(3);
        expect(screen.getByRole('button', { name: 'Show as list' })).toBeVisible();
    });
});

describe('renaming from the workspace panel', () => {
    it.each(['list', 'grid'] as const)(
        'renames in place through the menu, seen as a %s',
        async (shape) => {
            const rename = vi.spyOn(bridge.workspace, 'rename');

            shellStore.setState({ activeOriginId: ORIGIN });
            setPageShape('workspaces', shape);
            seed('Events');
            render(<WorkspacePanel />, { wrapper: Wrapper });

            openMenuOf('Events');
            fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
            typeName('Orders');
            fireEvent.keyDown(screen.getByRole('textbox', { name: 'Workspace name' }), {
                key: 'Enter',
            });

            await waitFor(() => {
                expect(rename).toHaveBeenCalledWith({ id: 'events', name: 'Orders' });
            });
        },
    );
});

describe('deleting from the workspace panel', () => {
    it('deletes the one that is open and moves the window to the next', async () => {
        shellStore.setState({ activeOriginId: ORIGIN });
        shellStore.getState().setActiveWorkspace('orders');
        workspacesStore.getState().setWorkspaces([
            { id: 'orders', kind: 'async', name: 'Orders', contents: null, modifiedAt: null },
            { id: 'events', kind: 'async', name: 'Events', contents: null, modifiedAt: null },
        ]);
        render(<WorkspacePanel />, { wrapper: Wrapper });

        openMenuOf('Orders');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));

        const question = await screen.findByRole('alertdialog', { name: 'Delete Orders?' });

        fireEvent.click(within(question).getByRole('button', { name: 'Delete' }));

        await waitFor(() => {
            expect(shellStore.getState().activeWorkspaceId).toBe('events');
        });
    });

    it('asks by name and removes the workspace when confirmed', async () => {
        const remove = vi.spyOn(bridge.workspace, 'delete');

        shellStore.setState({ activeOriginId: ORIGIN });
        shellStore.getState().setActiveWorkspace('events');
        workspacesStore.getState().setWorkspaces([
            { id: 'orders', kind: 'async', name: 'Orders', contents: null, modifiedAt: null },
            { id: 'events', kind: 'async', name: 'Events', contents: null, modifiedAt: null },
        ]);
        render(<WorkspacePanel />, { wrapper: Wrapper });

        openMenuOf('Orders');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));

        const question = await screen.findByRole('alertdialog', { name: 'Delete Orders?' });

        expect(question).toBeVisible();
        fireEvent.click(within(question).getByRole('button', { name: 'Delete' }));

        await waitFor(() => {
            expect(remove).toHaveBeenCalledWith({ id: 'orders' });
        });
        await waitFor(() => {
            expect(workspacesStore.getState().workspaces.map((each) => each.id)).toEqual([
                'events',
            ]);
        });
    });
});
