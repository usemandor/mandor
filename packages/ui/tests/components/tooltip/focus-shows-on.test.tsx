import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { focusShowsOn } from '../../../src/components/tooltip/focus-shows-on.js';
import { markPointing } from '../../../src/lib/mark-pointing.js';

/** A control with the focus, in a window that draws it or in one that does not. */
function controlWhere({ drawn }: { drawn: boolean }): HTMLElement {
    render(<button type="button">Abrir</button>);

    const control = screen.getByRole('button', { name: 'Abrir' });

    vi.spyOn(control, 'matches').mockImplementation(
        (selector) => selector === ':focus:not(:focus-visible)' && !drawn,
    );

    return control;
}

describe('the focus that opens the text of a control', () => {
    it('is the one the window draws', () => {
        expect(focusShowsOn(controlWhere({ drawn: true }))).toBe(true);
    });

    it('is not the one a pointer left behind', () => {
        expect(focusShowsOn(controlWhere({ drawn: false }))).toBe(false);
    });

    /** The browser draws it: a script moved it, and nothing had the focus before. */
    it('is not the one a menu gives back while the pointer is in use', () => {
        const stop = markPointing();

        fireEvent.pointerDown(document.body);

        const shows = focusShowsOn(controlWhere({ drawn: true }));

        stop();

        expect(shows).toBe(false);
    });
});
