import { pageViewStore } from '@mandor/shell';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OriginBar } from '../src/components/panel/OriginBar.js';
import { Wrapper } from './support/conflict-fixtures.js';
import { filterBy, pickState } from './support/origins-page.js';

function bar() {
    const handlers = { onFilterChange: vi.fn(), onQueryChange: vi.fn() };

    render(<OriginBar filter="all" query="" {...handlers} />, { wrapper: Wrapper });

    return handlers;
}

beforeEach(() => {
    pageViewStore.setState(pageViewStore.getInitialState());
});

describe('what narrows the origins (OriginBar)', () => {
    it('tells what is typed and the state that is picked, each apart', async () => {
        const { onFilterChange, onQueryChange } = bar();

        filterBy('team');

        expect(onQueryChange).toHaveBeenCalledWith('team');
        expect(onFilterChange).not.toHaveBeenCalled();

        await pickState('No response');

        expect(onFilterChange).toHaveBeenCalledWith('down');
    });

    it('changes the shape of this page and of no other', () => {
        bar();
        fireEvent.click(screen.getByRole('button', { name: 'Show as grid' }));

        expect(pageViewStore.getState().shapes).toEqual({ origins: 'grid', workspaces: 'list' });
        expect(screen.getByRole('button', { name: 'Show as list' })).toBeVisible();
    });
});
