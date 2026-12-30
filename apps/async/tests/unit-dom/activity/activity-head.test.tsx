import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ActivityHead } from '../../../src/renderer/activity/components/panel/ActivityHead.js';
import {
    ALL_SIDES,
    draw,
    ONE_ENTRY,
    openFilterMenu,
    Wrapper,
} from '../support/draw-activity-head.js';

describe('the head of the timeline', () => {
    it('offers the three sides of the traffic and keeps the way back out of reach while nothing is hidden', async () => {
        draw();

        openFilterMenu();

        expect(await screen.findByRole('menuitem', { name: 'Recibido' })).toBeVisible();
        expect(screen.getByRole('menuitem', { name: 'Enviado' })).toBeVisible();
        expect(screen.getByRole('menuitem', { name: 'Error' })).toBeVisible();
        expect(
            screen.getByRole('menuitem', { name: 'Solo los que no cumplen su schema' }),
        ).toBeVisible();
        // Radix marks a disabled line with the attribute, not with the property.
        expect(screen.getByRole('menuitem', { name: 'Mostrar todo' })).toHaveAttribute(
            'aria-disabled',
            'true',
        );
    });

    /** A menu where only some lines have a glyph leaves their labels out of line. */
    it('draws a glyph on every line of the filter', async () => {
        draw();

        openFilterMenu();

        const lines = await screen.findAllByRole('menuitem');

        expect(lines.filter((line) => line.querySelector('svg') === null)).toEqual([]);
    });

    it('asks the panel to drop one side and, from there, to bring every side back', async () => {
        const { onNarrowingChange, rerender } = draw();

        openFilterMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Recibido' }));

        expect(onNarrowingChange).toHaveBeenCalledWith({
            query: '',
            schemaOnly: false,
            keepalive: false,
            operationId: null,
            sides: { inbound: false, other: true, outbound: true },
        });

        // The head holds no state of its own: the answer arrives as new props.
        rerender({
            query: '',
            schemaOnly: false,
            keepalive: false,
            operationId: null,
            sides: { inbound: false, other: true, outbound: true },
        });

        openFilterMenu();

        expect(screen.getByRole('menuitem', { name: 'Mostrar todo' })).toBeEnabled();
        fireEvent.click(screen.getByRole('menuitem', { name: 'Mostrar todo' }));

        expect(onNarrowingChange).toHaveBeenLastCalledWith({
            query: '',
            schemaOnly: false,
            keepalive: true,
            operationId: null,
            sides: { inbound: true, other: true, outbound: true },
        });
    });

    it('asks the panel to keep only what breaks its schema, and says so while the mark is on', async () => {
        const { onNarrowingChange, rerender } = draw();

        openFilterMenu();
        fireEvent.click(
            await screen.findByRole('menuitem', { name: 'Solo los que no cumplen su schema' }),
        );

        expect(onNarrowingChange).toHaveBeenCalledWith({
            query: '',
            schemaOnly: true,
            keepalive: false,
            operationId: null,
            sides: { inbound: true, other: true, outbound: true },
        });

        rerender({
            query: '',
            schemaOnly: true,
            keepalive: false,
            operationId: null,
            sides: { inbound: true, other: true, outbound: true },
        });

        openFilterMenu();

        // The menu marks the line it holds: the chosen one carries the weight, not a glyph of
        // the menu's own — the triangle beside the text is the line's, and it stays.
        const item = screen.getByRole('menuitem', { name: 'Solo los que no cumplen su schema' });

        expect(item).toHaveClass('font-semibold');
        expect(screen.getByRole('menuitem', { name: 'Mostrar todo' })).toBeEnabled();
    });

    it('hands the query of the search to the panel as it is typed', () => {
        const { onNarrowingChange } = draw();

        const search = screen.getByRole('searchbox', { name: 'Buscar' });

        search.textContent = 'pedido';
        fireEvent.input(search);

        expect(onNarrowingChange).toHaveBeenCalledWith({
            query: 'pedido',
            schemaOnly: false,
            keepalive: false,
            operationId: null,
            sides: { inbound: true, other: true, outbound: true },
        });
    });

    it('keeps the two actions on what the timeline holds idle while there is nothing to act on', () => {
        draw(ALL_SIDES, []);

        expect(screen.getByRole('button', { name: 'Exportar' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Limpiar' })).toBeDisabled();
    });

    it('runs export and clear where the timeline says', () => {
        const { onClear, onExport } = draw();

        fireEvent.click(screen.getByRole('button', { name: 'Exportar' }));
        fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));

        expect(onExport).toHaveBeenCalledOnce();
        expect(onClear).toHaveBeenCalledOnce();
    });

    it('names the timeline in sentence case, with what it holds counted beside', () => {
        draw();

        const title = document.querySelector('[data-part="activity-head-title"]');

        expect(title).toHaveTextContent('Actividad');
        expect(title).not.toHaveClass('uppercase');
        expect(document.querySelector('[data-part="activity-tally"]')).toHaveTextContent('1 · 4 B');
    });

    /**
     * The search leads the actions on the right, what its owner gives it follows, and the filter,
     * the export and the clear close the row; the left holds the title and its tally alone.
     */
    it('lays the search out first, then what its owner gives it, then filter, export and clear', () => {
        render(
            <Wrapper>
                <ActivityHead
                    entries={ONE_ENTRY}
                    narrowing={ALL_SIDES}
                    onClear={vi.fn()}
                    onNarrowingChange={vi.fn()}
                    onExport={vi.fn()}
                >
                    <button type="button">Grabar</button>
                </ActivityHead>
            </Wrapper>,
        );

        const actions = document.querySelector('[data-part="activity-head-actions"]');
        const search = screen.getByRole('searchbox', { name: 'Buscar' });
        const record = screen.getByRole('button', { name: 'Grabar' });
        const filter = screen.getByRole('button', { name: 'Filtrar' });
        const exporting = screen.getByRole('button', { name: 'Exportar' });
        const clear = screen.getByRole('button', { name: 'Limpiar' });

        expect(actions).toContainElement(search);
        expectBefore(search, record);
        expectBefore(record, filter);
        expectBefore(filter, exporting);
        expectBefore(exporting, clear);
    });

    it('keeps nothing on the left but the title and its tally', () => {
        draw();

        const title = document.querySelector('[data-part="activity-head-title"]');
        const left = title?.parentElement;

        expect(left?.children).toHaveLength(2);
        expect(left).toContainElement(document.querySelector('[data-part="activity-tally"]'));
        expect(left).not.toContainElement(screen.getByRole('searchbox', { name: 'Buscar' }));
    });
});

function expectBefore(first: Element, second: Element): void {
    expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
}
