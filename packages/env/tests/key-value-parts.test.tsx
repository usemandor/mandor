import { byPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { KeyValueLine } from '../src/components/key-value/key-value-line.js';
import { at, editableOf, mount } from './support/key-value.js';

afterEach(cleanup);

const PARTS: KeyValueLine[] = [
    { disabled: false, id: '0', kind: 'text', name: 'title', value: 'Logo' },
    {
        contentType: 'image/png',
        disabled: false,
        id: '1',
        kind: 'file',
        name: 'photo',
        value: 'files/a.png',
    },
];

const WITH_TYPE = { contentType: true, description: true, value: true };

function write(cell: HTMLElement | null, text: string): void {
    if (cell === null) {
        throw new Error('no such cell');
    }

    fireEvent.focus(cell);
    cell.textContent = text;
    fireEvent.input(cell);
}

function lineSpy() {
    return vi.fn<(lines: readonly KeyValueLine[]) => void>();
}

function cellOf(container: HTMLElement, row: string, column: string): HTMLElement {
    const cell = editableOf(container, row, column);

    if (cell === null) {
        throw new Error(`no ${column} cell in row ${row}`);
    }

    return cell;
}

function choose(box: HTMLElement, name: string): void {
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name }));
}

function kindBoxes(): HTMLElement[] {
    return screen.getAllByRole('combobox', { name: 'Clase de campo' });
}

/** Radix opens a menu on the pointerdown of its trigger. */
function openColumns(): void {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Más acciones' }), {
        button: 0,
        ctrlKey: false,
    });
}

/** Draws KeyValuePartKind at the end of each key and KeyValueContentTypeCell in its column. */
describe('a table of the parts of a multipart body', () => {
    it('says of each part whether it is a text or a file, the empty last row too', () => {
        mount(undefined, { lines: PARTS, multipart: true });

        expect(kindBoxes().map((box) => box.textContent)).toEqual(['Texto', 'Archivo', 'Texto']);
    });

    it('gives no kind to the rows of any other table', () => {
        mount(undefined, { lines: PARTS });

        expect(screen.queryByRole('combobox', { name: 'Clase de campo' })).toBeNull();
    });

    it('changes the kind of a part', () => {
        const onLines = lineSpy();

        mount(onLines, { lines: PARTS, multipart: true });
        choose(at(kindBoxes(), 0), 'Archivo');

        expect(onLines.mock.lastCall?.[0][0]).toMatchObject({ kind: 'file', name: 'title' });
    });

    it('makes a part out of the kind chosen in the empty last row', () => {
        const onLines = lineSpy();

        mount(onLines, { lines: PARTS, multipart: true });
        choose(at(kindBoxes(), 2), 'Archivo');

        expect(onLines.mock.lastCall?.[0]).toHaveLength(3);
        expect(onLines.mock.lastCall?.[0][2]).toMatchObject({ kind: 'file', name: '', value: '' });
    });

    it('writes the content type of a part in its column, and says Auto while it has none', () => {
        const onLines = lineSpy();
        const container = mount(onLines, { columns: WITH_TYPE, lines: PARTS, multipart: true });

        expect(screen.getByRole('columnheader', { name: /Content-Type/u })).toBeInTheDocument();
        expect(editableOf(container, '0', 'contentType')?.dataset['placeholder']).toBe('Auto');

        write(editableOf(container, '0', 'contentType'), 'application/json');

        expect(onLines.mock.lastCall?.[0][0]).toMatchObject({ contentType: 'application/json' });
    });

    it('draws no content type column until it is asked for', () => {
        mount(undefined, { lines: PARTS, multipart: true });

        expect(screen.queryByRole('columnheader', { name: /Content-Type/u })).toBeNull();
    });

    it('offers its columns in a menu of boxes, under a title', () => {
        mount(undefined, { lines: PARTS, multipart: true });
        openColumns();

        const boxes = screen.getAllByRole('menuitemcheckbox');

        expect(screen.getByRole('menu')).toHaveTextContent('Mostrar columnas');
        expect(boxes.map((box) => [box.textContent, box.getAttribute('aria-checked')])).toEqual([
            ['Valor', 'true'],
            ['Content-Type', 'false'],
            ['Descripción', 'false'],
        ]);

        fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Content-Type' }));

        expect(screen.getByRole('columnheader', { name: /Content-Type/u })).toBeInTheDocument();
    });

    it('offers no content type to a table whose lines are no parts', () => {
        mount(undefined, { lines: PARTS });
        openColumns();

        expect(screen.queryByRole('menuitemcheckbox', { name: 'Content-Type' })).toBeNull();
    });

    it('walks from the key to the kind of the part with the tabulator, and back to it', () => {
        const container = mount(undefined, { lines: PARTS, multipart: true });
        const key = cellOf(container, '0', 'key');
        const value = cellOf(container, '0', 'value');

        act(() => {
            key.focus();
        });
        fireEvent.keyDown(key, { key: 'Tab' });

        expect(document.activeElement).toBe(at(kindBoxes(), 0));

        act(() => {
            value.focus();
        });
        fireEvent.keyDown(value, { key: 'Tab', shiftKey: true });

        expect(document.activeElement).toBe(at(kindBoxes(), 0));
    });

    it('asks for each thing in gray in the empty last row', () => {
        mount(undefined, {
            columns: { description: true, value: true },
            lines: PARTS,
            multipart: true,
        });

        const ghost = byPart('key-value-rows').querySelector('[data-kv-row="ghost"]');
        const asked = [...(ghost?.querySelectorAll('[data-placeholder]') ?? [])];

        expect(asked.map((each) => (each as HTMLElement).dataset['placeholder'])).toEqual([
            'Clave',
            'Valor',
            'Descripción',
        ]);
    });
});
