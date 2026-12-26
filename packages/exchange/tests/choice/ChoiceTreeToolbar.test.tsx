import { byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ChoiceTreeToolbar } from '../../src/choice/components/tree/ChoiceTreeToolbar.js';

import { AppProviders } from '../support/providers.js';

type Options = { allFolded?: boolean };

function renderToolbar(
    { allFolded = false }: Options = {},
    left?: ReactNode,
): { onFoldAll: ReturnType<typeof vi.fn>; onNeedleChange: ReturnType<typeof vi.fn> } {
    const onFoldAll = vi.fn();
    const onNeedleChange = vi.fn();

    render(
        <ChoiceTreeToolbar
            allFolded={allFolded}
            needle=""
            onFoldAll={onFoldAll}
            onNeedleChange={onNeedleChange}
        >
            {left}
        </ChoiceTreeToolbar>,
        { wrapper: AppProviders },
    );

    return { onFoldAll, onNeedleChange };
}

function filter(): HTMLElement {
    return screen.getByRole('searchbox', { name: 'Filter' });
}

describe('the line above a choice tree', () => {
    it('hands over what is typed in the filter', () => {
        const { onNeedleChange } = renderToolbar();

        filter().textContent = 'place';
        fireEvent.input(filter());

        expect(onNeedleChange).toHaveBeenCalledWith('place');
    });

    it('offers to fold everything while some branch is open, and asks for it with a press', () => {
        const { onFoldAll } = renderToolbar();

        fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));

        expect(onFoldAll).toHaveBeenCalledTimes(1);
    });

    it('offers to open everything once every branch is folded', () => {
        renderToolbar({ allFolded: true });

        expect(screen.getByRole('button', { name: 'Expand all' })).toBeEnabled();
        expect(screen.queryByRole('button', { name: 'Collapse all' })).toBeNull();
    });

    it('lets the filter take what the owner leaves of the line', () => {
        renderToolbar({}, <span>Format</span>);

        expect(byPart('sheet-bar')).toHaveTextContent('Format');
        expect(byPart('sheet-bar')).toContainElement(filter());
        expect(filter().closest('[class*="flex-1"]')).not.toBeNull();
    });
});
