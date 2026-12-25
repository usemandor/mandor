import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { onlyWhereFocusShows } from '../../../src/components/tooltip/focus-that-shows.js';
import { markPointing } from '../../../src/lib/mark-pointing.js';

/** Focuses a control in a window that draws the focus, or in one that does not, and says whether it was refused. */
function refusedWhere({ drawn }: { drawn: boolean }): boolean {
    const heard = vi.fn<(refused: boolean) => void>();

    render(
        <fieldset
            onFocus={(event) => {
                heard(event.isDefaultPrevented());
            }}
        >
            <button onFocus={onlyWhereFocusShows} type="button">
                Abrir
            </button>
        </fieldset>,
    );

    const control = screen.getByRole('button', { name: 'Abrir' });

    vi.spyOn(control, 'matches').mockImplementation(
        (selector) => selector === ':focus:not(:focus-visible)' && !drawn,
    );
    act(() => {
        control.focus();
    });
    expect(heard).toHaveBeenCalledOnce();

    return heard.mock.calls[0]?.[0] === true;
}

describe('the focus that opens the text of a control', () => {
    it('is the one the window draws', () => {
        expect(refusedWhere({ drawn: true })).toBe(false);
    });

    it('is not the one a pointer left behind', () => {
        expect(refusedWhere({ drawn: false })).toBe(true);
    });

    /** The browser draws it: a script moved it, and nothing had the focus before. */
    it('is not the one a menu gives back while the pointer is in use', () => {
        const stop = markPointing();

        fireEvent.pointerDown(document.body);

        const refused = refusedWhere({ drawn: true });

        stop();

        expect(refused).toBe(true);
    });
});
