import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { addsToControl } from '../../../src/components/tooltip/adds-to-control.js';

/** A control whose words take `words` of the 100 it has: jsdom lays nothing out. */
function controlOf(words: number, expanded?: boolean): HTMLElement {
    render(
        <button aria-expanded={expanded} aria-haspopup="menu" type="button">
            Importar
        </button>,
    );

    const control = screen.getByRole('button');

    vi.spyOn(control, 'clientWidth', 'get').mockReturnValue(100);
    vi.spyOn(control, 'scrollWidth', 'get').mockReturnValue(words);

    return control;
}

describe('a text and what its control already says', () => {
    it.each([
        ['another text', false, 80, true],
        ['the same words, whole', true, 100, false],
        ['the same words, cut', true, 101, true],
    ])('%s', (_case, whenCut, words, adds) => {
        expect(addsToControl(controlOf(words), whenCut)).toBe(adds);
    });

    it('measures the line of text a control holds, not the box around it', () => {
        render(
            <div data-testid="cell">
                <span data-part="editable">Importar</span>
            </div>,
        );

        const line = screen.getByText('Importar');

        vi.spyOn(line, 'clientWidth', 'get').mockReturnValue(100);
        vi.spyOn(line, 'scrollWidth', 'get').mockReturnValue(101);

        expect(addsToControl(screen.getByTestId('cell'), true)).toBe(true);
    });

    it.each([
        ['nothing over the open list of the control', true, false],
        ['something once the list is closed', false, true],
    ])('%s', (_case, expanded, adds) => {
        expect(addsToControl(controlOf(200, expanded), true)).toBe(adds);
    });
});
