import { SearchIcon } from '@mandor/icons';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SearchInput } from '../../../src/components/input/SearchInput.js';
import { byPart } from '../../../src/testing/by-part.js';

describe('the field a list is narrowed with', () => {
    it('names its line after what the list is narrowed by', () => {
        render(<SearchInput label="Filtrar" onValueChange={vi.fn()} value="" />);

        expect(screen.getByRole('searchbox', { name: 'Filtrar' })).toBeVisible();
        expect(byPart('input')).toBeInTheDocument();
    });

    /**
     * The glyph is what tells this field apart from every other one-line field, so it is drawn
     * here and is not a slot: it stands in front of the line, at the small optical size.
     */
    it('draws its own magnifier in front of the line', () => {
        render(<SearchInput label="Filtrar" onValueChange={vi.fn()} value="" />);

        const glyph = byPart('input').querySelector('svg');
        const magnifier = render(<SearchIcon size="sm" />).container.querySelector('path');

        expect(glyph).not.toBeNull();
        expect(glyph?.querySelector('path')).toHaveAttribute('d', magnifier?.getAttribute('d'));
        expect(glyph).toHaveAttribute('width', '14');
        expect(glyph).toHaveAttribute('aria-hidden', 'true');
    });

    /** A field like any other: its line, over the ground of whatever holds it. */
    it('draws its line over the ground of what holds it', () => {
        render(<SearchInput label="Filtrar" onValueChange={vi.fn()} value="" />);

        expect(byPart('input')).toHaveClass('border-border-strong', 'bg-transparent');
        expect(byPart('input')).not.toHaveClass('bg-surface-sunken', 'bg-surface-control');
    });

    /** It changes nothing, so the focus darkens its edge and lifts it, without the accent. */
    it('takes the focus in the quiet frame, not the accent one', () => {
        render(<SearchInput label="Filtrar" onValueChange={vi.fn()} value="" />);

        expect(byPart('input')).toHaveAttribute('data-focus-frame', 'quiet');
    });

    /** A search whose results hang under it keeps the focus and names the one it walked to. */
    it('names the list of results it walks and the one it stands on', () => {
        render(
            <SearchInput
                activeDescendant="result-2"
                controls="results"
                label="Filtrar"
                onValueChange={vi.fn()}
                value=""
            />,
        );

        const line = screen.getByRole('searchbox', { name: 'Filtrar' });

        expect(line).toHaveAttribute('aria-controls', 'results');
        expect(line).toHaveAttribute('aria-activedescendant', 'result-2');
    });

    it('reports what the line received', () => {
        const onValueChange = vi.fn();

        render(<SearchInput label="Filtrar" onValueChange={onValueChange} value="" />);

        const textbox = screen.getByRole('searchbox', { name: 'Filtrar' });

        textbox.textContent = 'gateway';
        fireEvent.input(textbox);

        expect(onValueChange).toHaveBeenLastCalledWith('gateway');
    });

    /** The Escape of a dialog empties the filter with the focus in it: the words stayed on screen. */
    it('shows empty as soon as its owner empties it, with the focus still in it', () => {
        const field = (value: string) => (
            <SearchInput label="Filtrar" onValueChange={vi.fn()} value={value} />
        );
        const { rerender } = render(field(''));
        const line = screen.getByRole('searchbox', { name: 'Filtrar' });

        act(() => {
            line.focus();
        });
        line.textContent = 'gateway';
        fireEvent.input(line);
        rerender(field('gateway'));

        expect(line).toHaveTextContent('gateway');

        rerender(field(''));

        expect(line).toHaveFocus();
        expect(line).toBeEmptyDOMElement();
    });

    it('hands the editable span to whoever asked to put the caret in it', () => {
        const editableRef = { current: null as HTMLSpanElement | null };

        render(
            <SearchInput
                editableRef={editableRef}
                label="Filtrar"
                onValueChange={vi.fn()}
                value=""
            />,
        );

        expect(editableRef.current).toBe(screen.getByRole('searchbox', { name: 'Filtrar' }));
    });

    /** A search field is announced as one: role searchbox, not the generic textbox. */
    it('is a searchbox, not a plain textbox', () => {
        render(<SearchInput label="Filtrar" onValueChange={vi.fn()} value="" />);

        expect(screen.getByRole('searchbox', { name: 'Filtrar' })).toBeInTheDocument();
    });

    it('carries the placeholder down to the line', () => {
        render(
            <SearchInput label="Filtrar" onValueChange={vi.fn()} placeholder="Buscar" value="" />,
        );

        expect(screen.getByRole('searchbox', { name: 'Filtrar' })).toHaveAttribute(
            'data-placeholder',
            'Buscar',
        );
    });
});
