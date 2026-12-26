import { pageViewStore, setPageShape, shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OriginEntries } from '../src/components/panel/OriginEntries.js';
import { Wrapper } from './support/conflict-fixtures.js';
import { entryNames, LOCAL, MIRROR, TEAM } from './support/origins-page.js';

function entries(renamingId: string | null = null) {
    const actions = {
        askEmpty: vi.fn(),
        askRemove: vi.fn(),
        askRename: vi.fn(),
        cancelRename: vi.fn(),
        check: vi.fn(),
        open: vi.fn(),
        rename: vi.fn(() => true),
    };

    render(
        <OriginEntries
            actions={actions}
            checks={{ mirror: true, team: true }}
            origins={[TEAM, MIRROR, LOCAL]}
            renamingId={renamingId}
        />,
        { wrapper: Wrapper },
    );

    return actions;
}

function choose(origin: string, action: string): void {
    const entry = screen.getByRole('listitem', { name: origin });

    fireEvent.pointerDown(within(entry).getByRole('button', { name: 'Origins actions' }), {
        button: 0,
        ctrlKey: false,
        pointerType: 'mouse',
    });
    fireEvent.click(screen.getByRole('menuitem', { name: action }));
}

beforeEach(() => {
    shellStore.getState().reset();
    pageViewStore.setState(pageViewStore.getInitialState());
});

describe('the entries of the origins page (OriginEntries)', () => {
    it('lists the local one first and the rest by name, as rows or as cards', () => {
        entries();

        expect(entryNames()).toEqual(['Local', 'Mirror', 'Team']);
        expect(byPart('page-list')).toBeVisible();
    });

    it('shows them as cards once the page is a grid', () => {
        setPageShape('origins', 'grid');
        entries();

        expect(entryNames()).toEqual(['Local', 'Mirror', 'Team']);
        expect(byPart('page-grid')).toBeVisible();
    });

    it('says how the synchronization goes only on the open one', () => {
        shellStore.setState({
            activeOriginId: 'team',
            syncState: { busy: false, state: 'conflict' },
        });
        entries();

        expect(screen.getByRole('listitem', { name: 'Team' })).toHaveTextContent(
            'There are conflicts',
        );
        expect(screen.getByRole('listitem', { name: 'Mirror' })).toHaveTextContent('Reachable');
    });

    it.each([
        ['Check connection', 'check'],
        ['Rename', 'askRename'],
        ['Empty', 'askEmpty'],
        ['Remove from list', 'askRemove'],
    ] as const)('hands «%s» over with the origin of its entry', (label, action) => {
        const actions = entries();

        choose('Mirror', label);

        expect(actions[action]).toHaveBeenCalledExactlyOnceWith(MIRROR);
    });

    it('opens the origin of its entry', () => {
        const { open } = entries();
        const entry = screen.getByRole('listitem', { name: 'Team' });

        fireEvent.click(within(entry).getByRole('button', { name: 'Open' }));

        expect(open).toHaveBeenCalledExactlyOnceWith(TEAM);
    });

    it('writes a name only on the one being renamed, and hands it over with it', () => {
        const { rename } = entries('mirror');
        const field = screen.getByRole('textbox', { name: 'Name' });

        field.textContent = 'Copy';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(rename).toHaveBeenCalledExactlyOnceWith(MIRROR, 'Copy');
    });
});
