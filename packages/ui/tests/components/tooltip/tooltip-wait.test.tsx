import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RowLabel } from '../../../src/components/row/RowLabel.js';
import { Tooltip } from '../../../src/components/tooltip/Tooltip.js';
import { TooltipProvider } from '../../../src/components/tooltip/TooltipProvider.js';

const WAIT_MS = 1500;
const CUT_WAIT_MS = 400;
/** Longer than the while in which the next text shows at once. */
const A_WHILE_MS = 400;

function pass(ms: number): void {
    act(() => {
        vi.advanceTimersByTime(ms);
    });
}

function pointAt(control: HTMLElement): void {
    fireEvent.pointerEnter(control);
    fireEvent.pointerMove(control);
}

function leave(control: HTMLElement): void {
    fireEvent.pointerLeave(control);
    fireEvent.pointerMove(document.body, { clientX: 500, clientY: 500 });
}

/** Draws a control beside the one whose text has to wait, and hands over the first. */
function drawBeside(first: ReactElement, name: string): HTMLElement {
    render(
        <TooltipProvider>
            {first}
            <Tooltip content="Exportar todo">
                <button type="button">Exportar</button>
            </Tooltip>
        </TooltipProvider>,
    );

    return screen.getByText(name);
}

function expectNextToWait(): void {
    pointAt(screen.getByRole('button', { name: 'Exportar' }));
    pass(WAIT_MS - 100);
    expect(screen.queryByRole('tooltip')).toBeNull();

    pass(100);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Exportar todo');
}

/** jsdom lays nothing out: the width of a text that does not fit is written by hand. */
function cutEveryText(): void {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(200);
}

describe('the wait of a text, one for the whole window', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('is skipped by whoever comes straight from another text', () => {
        const first = drawBeside(
            <Tooltip content="Importar todo">
                <button type="button">Importar</button>
            </Tooltip>,
            'Importar',
        );

        pointAt(first);
        pass(WAIT_MS);
        expect(screen.getByRole('tooltip')).toHaveTextContent('Importar todo');

        leave(first);
        pointAt(screen.getByRole('button', { name: 'Exportar' }));

        expect(screen.getByRole('tooltip')).toHaveTextContent('Exportar todo');
    });

    it('is short for a text its control cuts, and ends as the pointer leaves', () => {
        cutEveryText();

        const first = drawBeside(
            <Tooltip content="Importar todo" whenCut>
                <button type="button">Importar</button>
            </Tooltip>,
            'Importar',
        );

        pointAt(first);
        pass(CUT_WAIT_MS - 50);
        expect(screen.queryByRole('tooltip')).toBeNull();

        pass(50);
        expect(screen.getByRole('tooltip')).toHaveTextContent('Importar todo');

        fireEvent.pointerLeave(first);
        expect(screen.queryByRole('tooltip')).toBeNull();
    });

    it('holds after a control that had nothing to add', () => {
        const first = drawBeside(
            <Tooltip content="Importar" whenCut>
                <button type="button">Importar</button>
            </Tooltip>,
            'Importar',
        );

        pointAt(first);
        pass(WAIT_MS);
        leave(first);

        expectNextToWait();
    });

    it('holds after a text closed by a press the control kept to itself', () => {
        const first = drawBeside(
            <Tooltip content="Importar todo">
                <button
                    onPointerDown={(event) => {
                        event.preventDefault();
                    }}
                    type="button"
                >
                    Importar
                </button>
            </Tooltip>,
            'Importar',
        );

        pointAt(first);
        pass(WAIT_MS);
        fireEvent.pointerDown(first);
        expect(screen.queryByRole('tooltip')).toBeNull();

        leave(first);
        pass(A_WHILE_MS);

        expectNextToWait();
    });

    it('holds after the whole name of a row', () => {
        cutEveryText();

        const first = drawBeside(<RowLabel>pasarela de pagos</RowLabel>, 'pasarela de pagos');

        fireEvent.pointerEnter(first);
        pointAt(screen.getByText('pasarela de pagos'));
        pass(WAIT_MS);
        expect(screen.getByRole('tooltip')).toHaveTextContent('pasarela de pagos');

        leave(screen.getByText('pasarela de pagos', { selector: '[data-part="row-label"] *' }));
        pass(A_WHILE_MS);

        expectNextToWait();
    });

    it('ends with the press that comes before it', () => {
        const first = drawBeside(
            <Tooltip content="Importar todo">
                <button
                    onPointerDown={(event) => {
                        event.preventDefault();
                    }}
                    type="button"
                >
                    Importar
                </button>
            </Tooltip>,
            'Importar',
        );

        pointAt(first);
        pass(WAIT_MS - 100);
        fireEvent.pointerDown(first);
        pass(WAIT_MS);

        expect(screen.queryByRole('tooltip')).toBeNull();
    });
});
