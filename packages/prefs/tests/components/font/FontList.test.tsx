import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FontList } from '../../../src/components/font/FontList.js';

afterEach(cleanup);

function renderList(chosen: string, families: readonly string[]) {
    const onPick = vi.fn();

    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <FontList
                    chosen={chosen}
                    fonts={{ families, fixed: new Set(), measuring: false }}
                    label="Application font"
                    onPick={onPick}
                />
            </TooltipProvider>
        </MessagesProvider>,
    );

    return onPick;
}

describe('the installed fonts to choose from', () => {
    it('opens on the font held, with the search ready to write in', () => {
        renderList('Verdana', ['Arial', 'Verdana']);

        expect(screen.getByRole('searchbox', { name: 'Search fonts' })).toHaveFocus();
        expect(screen.getByRole('option', { name: 'Verdana' })).toHaveAttribute(
            'aria-selected',
            'true',
        );
    });

    it('hands over the font pressed', () => {
        const onPick = renderList('', ['Arial', 'Verdana']);

        fireEvent.click(screen.getByRole('option', { name: 'Arial' }));

        expect(onPick).toHaveBeenCalledExactlyOnceWith('Arial');
    });

    it('says so when no font is called as written', () => {
        renderList('', ['Arial']);

        const search = screen.getByRole('searchbox', { name: 'Search fonts' });

        search.textContent = 'zzz';
        fireEvent.input(search);

        expect(screen.queryByRole('option')).toBeNull();
        expect(screen.getByText(/no font/i)).toBeVisible();
    });
});
