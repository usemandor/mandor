import { pageViewStore } from '@mandor/shell';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WorkspaceBar } from '../src/components/panel/WorkspaceBar.js';
import { filterBy, PageProviders } from './support/workspaces-page.js';

beforeEach(() => {
    pageViewStore.setState(pageViewStore.getInitialState());
});

describe('what narrows and orders the workspaces (WorkspaceBar)', () => {
    it('tells what is typed', () => {
        const onQueryChange = vi.fn();

        render(<WorkspaceBar onQueryChange={onQueryChange} query="" />, {
            wrapper: PageProviders,
        });
        filterBy('orders');

        expect(onQueryChange).toHaveBeenCalledWith('orders');
    });

    it('remembers the order that is picked', async () => {
        render(<WorkspaceBar onQueryChange={vi.fn()} query="" />, { wrapper: PageProviders });
        fireEvent.pointerDown(screen.getByRole('combobox', { name: 'Sort' }), {
            button: 0,
            ctrlKey: false,
            pointerType: 'mouse',
        });
        await act(() => {
            fireEvent.click(screen.getByRole('option', { name: 'By name' }));

            return Promise.resolve();
        });

        expect(pageViewStore.getState().workspaceOrder).toBe('name');
        expect(screen.getByRole('combobox', { name: 'Sort' })).toHaveTextContent('By name');
    });

    it('changes the shape of this page and of no other', () => {
        render(<WorkspaceBar onQueryChange={vi.fn()} query="" />, { wrapper: PageProviders });
        fireEvent.click(screen.getByRole('button', { name: 'Show as grid' }));

        expect(pageViewStore.getState().shapes).toEqual({ origins: 'list', workspaces: 'grid' });
    });
});
