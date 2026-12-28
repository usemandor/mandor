import { TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { KeyValueCell } from '../src/components/key-value/KeyValueCell.js';

const TEXT = 'Solo esos campos de la respuesta';

function draw(text: string | undefined): HTMLElement {
    render(
        <TooltipProvider>
            <table>
                <tbody>
                    <tr>
                        <KeyValueCell column="description" text={text}>
                            <span data-part="editable">{TEXT}</span>
                        </KeyValueCell>
                    </tr>
                </tbody>
            </table>
        </TooltipProvider>,
    );

    return screen.getByRole('cell');
}

/** jsdom lays nothing out: how much of the line fits is written by hand. */
function lineTakes(width: number): void {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(width);
}

function restOn(cell: HTMLElement): void {
    fireEvent.pointerEnter(cell);
    fireEvent.pointerMove(cell);
    act(() => {
        vi.advanceTimersByTime(1500);
    });
}

describe('a cell of a pair', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        cleanup();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('tells under the pointer the whole text its line cuts', () => {
        lineTakes(200);
        restOn(draw(TEXT));

        expect(screen.getByRole('tooltip')).toHaveTextContent(TEXT);
    });

    it('says nothing of a text that fits', () => {
        lineTakes(100);
        restOn(draw(TEXT));

        expect(screen.queryByRole('tooltip')).toBeNull();
    });

    it('never tells a text it was not given to tell', () => {
        lineTakes(200);
        restOn(draw(undefined));

        expect(screen.queryByRole('tooltip')).toBeNull();
    });
});
