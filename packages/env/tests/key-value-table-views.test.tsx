import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { at, mount } from './support/key-value.js';

afterEach(cleanup);

describe('the other faces of the key-value table', () => {
    it('says the same lines as one bulk text, and writes each change of it as it is made', () => {
        const onLinesChange = vi.fn();

        mount(onLinesChange);

        fireEvent.click(screen.getByRole('button', { name: 'Edición masiva' }));

        const bulk = screen.getByRole('textbox', { name: 'Edición masiva de pares' });

        expect(bulk).toHaveValue('start:2024-07-16\n//end:2024-08-16\ntoken:{{token}}');
        expect(onLinesChange).not.toHaveBeenCalled();

        fireEvent.change(bulk, {
            target: { value: 'start:2024-07-20\n//end:2024-08-16\ntoken:{{token}}' },
        });

        expect(onLinesChange).toHaveBeenCalledTimes(1);
        expect(onLinesChange).toHaveBeenLastCalledWith([
            expect.objectContaining({ id: '0', name: 'start', value: '2024-07-20' }),
            expect.objectContaining({ id: '1', name: 'end' }),
            expect.objectContaining({ id: '2', name: 'token' }),
        ]);
    });

    it('keeps the words of a line whose name is written over in the bulk text, and writes nothing on return', () => {
        const onLinesChange = vi.fn();

        mount(onLinesChange);

        fireEvent.click(screen.getByRole('button', { name: 'Edición masiva' }));
        fireEvent.change(screen.getByRole('textbox', { name: 'Edición masiva de pares' }), {
            target: { value: 'start:2024-07-16\n//end:2024-08-16\nescribe al momento:{{token}}' },
        });

        expect(onLinesChange).toHaveBeenLastCalledWith([
            expect.objectContaining({ id: '0', name: 'start' }),
            expect.objectContaining({ id: '1', name: 'end' }),
            expect.objectContaining({
                description: 'Token del entorno',
                id: '2',
                meta: { type: 'number' },
                name: 'escribe al momento',
            }),
        ]);

        fireEvent.click(screen.getByRole('button', { name: 'Editar clave-valor' }));

        expect(onLinesChange).toHaveBeenCalledTimes(1);
    });

    it('shows the description column only while the menu asks for it', () => {
        mount();

        expect(screen.queryByText('Descripción')).toBeNull();

        fireEvent.pointerDown(screen.getByRole('button', { name: 'Más acciones' }));

        fireEvent.click(at(screen.getAllByRole('menuitemcheckbox', { name: 'Descripción' }), 0));

        expect(screen.getByText('Descripción')).toBeVisible();
    });

    it('offers the type of a pair only in a table that carries types', () => {
        mount(undefined, { typed: false });

        expect(screen.queryByRole('button', { name: 'Tipo' })).toBeNull();
    });

    it('promises a type from the popover, and wears it as a badge on the key', () => {
        mount(undefined, { typed: true });

        expect(screen.getByText('number')).toBeVisible();

        fireEvent.click(at(screen.getAllByRole('button', { name: 'Tipo' }), 0));

        const combo = screen.getByRole('combobox', { name: 'Tipo' });

        fireEvent.keyDown(combo, { key: 'Enter' });

        fireEvent.click(at(screen.getAllByRole('option', { name: 'string' }), 0));

        expect(screen.getAllByText('string')[0]).toBeVisible();
    });

    it('paints the key column the same where the keys are given', () => {
        const given = mount(undefined, { fixedKeys: true });
        const written = mount(undefined, {});
        const keyColumnOf = (table: HTMLElement) => [
            table.querySelector('th[data-column="key"]'),
            table.querySelector('[data-kv-row="0"] [data-kv-cell="key"]'),
        ];

        expect(keyColumnOf(given).map((cell) => cell?.className)).toEqual(
            keyColumnOf(written).map((cell) => cell?.className),
        );
    });
});
