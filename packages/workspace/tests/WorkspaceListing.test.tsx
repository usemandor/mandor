import { bridge, pageViewStore, shellStore } from '@mandor/shell';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WorkspaceListing } from '../src/components/panel/WorkspaceListing.js';
import { listed, PageProviders } from './support/workspaces-page.js';

const EVENTS = listed('Events');
const ORDERS = listed('Orders');

function listing(workspaces = [EVENTS, ORDERS], canCreate = true) {
    const handlers = { onCreate: vi.fn(), onDelete: vi.fn() };

    render(<WorkspaceListing canCreate={canCreate} workspaces={workspaces} {...handlers} />, {
        wrapper: PageProviders,
    });

    return handlers;
}

function choose(workspace: string, action: string): void {
    const entry = screen.getByRole('listitem', { name: workspace });

    fireEvent.pointerDown(within(entry).getByRole('button', { name: 'Workspace options' }), {
        button: 0,
        ctrlKey: false,
        pointerType: 'mouse',
    });
    fireEvent.click(screen.getByRole('menuitem', { name: action }));
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    pageViewStore.setState(pageViewStore.getInitialState());
});

describe('the workspaces of the page (WorkspaceListing)', () => {
    it('offers to create the first one when there is none', () => {
        const { onCreate } = listing([]);

        fireEvent.click(screen.getByRole('button', { name: 'New workspace' }));

        expect(screen.getByText('No workspaces')).toBeVisible();
        expect(screen.queryByRole('searchbox')).toBeNull();
        expect(onCreate).toHaveBeenCalledTimes(1);
    });

    it('waits for an origin to create the first one in', () => {
        listing([], false);

        expect(screen.getByRole('button', { name: 'New workspace' })).toBeDisabled();
    });

    it('says which one is to be deleted', () => {
        const { onDelete } = listing();

        choose('Orders', 'Delete');

        expect(onDelete).toHaveBeenCalledExactlyOnceWith(ORDERS);
    });

    it('keeps the line open while the name is blank, and asks main for nothing', () => {
        const rename = vi.spyOn(bridge.workspace, 'rename');

        listing();
        choose('Orders', 'Rename');

        const field = screen.getByRole('textbox', { name: 'Workspace name' });

        field.textContent = '  ';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(screen.getByRole('textbox', { name: 'Workspace name' })).toBeVisible();
        expect(rename).not.toHaveBeenCalled();
    });

    it('gives the name back with Escape', () => {
        listing();
        choose('Orders', 'Rename');
        fireEvent.keyDown(screen.getByRole('textbox', { name: 'Workspace name' }), {
            key: 'Escape',
        });

        expect(screen.queryByRole('textbox', { name: 'Workspace name' })).toBeNull();
        expect(screen.getByRole('listitem', { name: 'Orders' })).toHaveTextContent('Orders');
    });
});
