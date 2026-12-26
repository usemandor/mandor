import { byPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { KeyValueTools } from '../src/components/key-value/KeyValueTools.js';
import { BOTH, mountInTable, VALUE_ONLY } from './support/key-value-state.js';

afterEach(cleanup);

/** Focuses a command and reads what its tooltip says. */
async function saidBy(name: string): Promise<string | null> {
    act(() => {
        screen.getByRole('button', { name }).focus();
    });

    return (await screen.findByRole('tooltip')).textContent;
}

/** Radix opens a menu on the pointerdown of its trigger. */
function openMenu(name: string): void {
    fireEvent.pointerDown(screen.getByRole('button', { name }), { button: 0, ctrlKey: false });
}

describe('the ways to work a whole table', () => {
    it('switches between the rows and the bulk text, and the button says where it goes', () => {
        mountInTable(<KeyValueTools />);

        fireEvent.click(screen.getByRole('button', { name: 'Edición masiva' }));

        expect(screen.getByLabelText('Estado')).toHaveTextContent('bulk');

        fireEvent.click(screen.getByRole('button', { name: 'Editar clave-valor' }));

        expect(screen.getByLabelText('Estado')).toBeEmptyDOMElement();
    });

    /** A narrow table leaves the glyph alone, so the name and the tooltip cannot hang on the word. */
    it('carries a glyph beside the word of bulk edit, and says it in a tooltip too', async () => {
        mountInTable(<KeyValueTools />);

        const open = screen.getByRole('button', { name: 'Edición masiva' });

        expect(byPart('icon', open)).toBeInTheDocument();
        await expect(saidBy('Edición masiva')).resolves.toBe('Edición masiva');
    });

    it('keeps the way back to the rows in words alone, with the line to itself', () => {
        mountInTable(<KeyValueTools />);

        fireEvent.click(screen.getByRole('button', { name: 'Edición masiva' }));

        const back = screen.getByRole('button', { name: 'Editar clave-valor' });

        expect(back.querySelector('[data-part="icon"]')).toBeNull();
    });

    it('takes the bulk text away when the owner says the lines are one truth', () => {
        mountInTable(<KeyValueTools />, { bulkEdit: false });

        expect(screen.queryByRole('button', { name: 'Edición masiva' })).toBeNull();
    });

    it('turns the value and the description column on and off from its menu', () => {
        const { onColumns } = mountInTable(<KeyValueTools />, { columns: BOTH });

        openMenu('Más acciones');

        fireEvent.click(screen.getByRole('menuitem', { name: 'Valor' }));
        expect(onColumns).toHaveBeenLastCalledWith({ description: true, value: false });

        openMenu('Más acciones');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Descripción' }));
        expect(onColumns).toHaveBeenLastCalledWith({ description: false, value: false });
    });

    it('offers the column menu only to a table that lets its columns go', () => {
        mountInTable(<KeyValueTools />, { columnMenu: false });

        expect(screen.queryByRole('button', { name: 'Más acciones' })).toBeNull();
    });

    it('offers the book of presets only to a table that was given one', () => {
        mountInTable(<KeyValueTools />);
        expect(screen.queryByRole('button', { name: 'Preajustes' })).toBeNull();
    });

    it('offers the book of presets beside the bulk text, with a tooltip of its own', async () => {
        mountInTable(<KeyValueTools />, { presets: [] });

        expect(screen.getByRole('button', { name: 'Preajustes' })).toBeVisible();
        await expect(saidBy('Preajustes')).resolves.toBe('Preajustes');
    });

    it('puts the presets and the column menu away while the text is bulk', () => {
        mountInTable(<KeyValueTools />, { columns: VALUE_ONLY, presets: [] });

        fireEvent.click(screen.getByRole('button', { name: 'Edición masiva' }));

        expect(screen.queryByRole('button', { name: 'Preajustes' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Más acciones' })).toBeNull();
    });
});
