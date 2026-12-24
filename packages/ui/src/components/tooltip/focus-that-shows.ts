import type { FocusEvent } from 'react';

/** Keeps the text of a tooltip shut when the focus lands where the window draws none. */
export function onlyWhereFocusShows(event: FocusEvent<HTMLElement>): void {
    if (event.currentTarget.matches(':focus:not(:focus-visible)')) {
        event.preventDefault();
    }
}
