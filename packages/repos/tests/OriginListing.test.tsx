import { pageViewStore, shellStore } from '@mandor/shell';
import type { Origin } from '@mandor/schema';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OriginListing } from '../src/components/panel/OriginListing.js';
import { Wrapper } from './support/conflict-fixtures.js';
import { entryNames, filterBy, LOCAL, MIRROR, pickState, TEAM } from './support/origins-page.js';

const ACTIONS = {
    askEmpty: vi.fn(),
    askRemove: vi.fn(),
    askRename: vi.fn(),
    cancelRename: vi.fn(),
    check: vi.fn(),
    open: vi.fn(),
    rename: vi.fn(() => true),
};

function listing(origins: readonly Origin[] = [LOCAL, TEAM, MIRROR]): void {
    render(
        <OriginListing
            actions={ACTIONS}
            checks={{ mirror: false, team: 'checking' }}
            origins={origins}
            renamingId={null}
        />,
        { wrapper: Wrapper },
    );
}

beforeEach(() => {
    shellStore.getState().reset();
    pageViewStore.setState(pageViewStore.getInitialState());
});

describe('the origins of the page (OriginListing)', () => {
    it('shows nothing while the list has not been read', () => {
        listing([]);

        expect(screen.queryByRole('searchbox')).toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
    });

    it('keeps one that is still being asked with the available ones', async () => {
        listing();
        await pickState('Available');

        expect(entryNames()).toEqual(['Local', 'Team']);
        expect(screen.getByRole('status')).toHaveTextContent('2 of 3 origins');
    });

    it('narrows by the text and the state at once, and clears both from the empty box', async () => {
        listing();
        await pickState('No response');

        expect(entryNames()).toEqual(['Mirror']);

        filterBy('github');

        expect(screen.getByRole('status')).toHaveTextContent('No origins match the filter');

        fireEvent.click(screen.getByRole('button', { name: 'Clear the filter' }));

        expect(entryNames()).toEqual(['Local', 'Mirror', 'Team']);
        expect(screen.getByRole('combobox', { name: 'State' })).toHaveTextContent('All');
        expect(screen.getByRole('searchbox', { name: 'Filter' })).toHaveTextContent('');
    });
});
