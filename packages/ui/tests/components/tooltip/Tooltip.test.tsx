import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Tooltip } from '../../../src/components/tooltip/Tooltip.js';
import { TooltipProvider } from '../../../src/components/tooltip/TooltipProvider.js';

function draw(): HTMLElement {
    render(
        <TooltipProvider delayDuration={0}>
            <Tooltip content="Importar">
                <button type="button">Abrir</button>
            </Tooltip>
        </TooltipProvider>,
    );

    return screen.getByRole('button', { name: 'Abrir' });
}

describe('the text a control says of itself', () => {
    it('opens for whoever reaches the control with the keyboard', async () => {
        const control = draw();

        act(() => {
            control.focus();
        });

        await expect(screen.findByRole('tooltip')).resolves.toHaveTextContent('Importar');
    });

    /** jsdom draws every focus, so the answer of a window that draws none here is written by hand. */
    it('stays shut when a dialog closed with the pointer gives the focus back', () => {
        const control = draw();
        const matches = vi
            .spyOn(control, 'matches')
            .mockImplementation((selector) => selector === ':focus:not(:focus-visible)');

        act(() => {
            control.focus();
        });

        expect(matches).toHaveBeenCalled();
        expect(control).toHaveFocus();
        expect(screen.queryByRole('tooltip')).toBeNull();
    });

    it('says a text the control shows only while the control cuts it, when asked to', async () => {
        render(
            <TooltipProvider delayDuration={0}>
                <Tooltip content="Importar" whenCut>
                    <button type="button">Importar</button>
                </Tooltip>
            </TooltipProvider>,
        );

        const control = screen.getByRole('button');

        act(() => {
            control.focus();
        });

        expect(screen.queryByRole('tooltip')).toBeNull();

        // jsdom lays nothing out: the width of a text that does not fit is written by hand.
        vi.spyOn(control, 'scrollWidth', 'get').mockReturnValue(200);
        act(() => {
            control.blur();
        });
        act(() => {
            control.focus();
        });

        await expect(screen.findByRole('tooltip')).resolves.toHaveTextContent('Importar');
    });
});
