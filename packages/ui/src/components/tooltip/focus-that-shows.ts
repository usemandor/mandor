import type { FocusEvent } from 'react';

import { isPointing } from '../../lib/mark-pointing.js';

/** Keeps the text of a tooltip shut when the focus lands where the window draws none. */
export function onlyWhereFocusShows(event: FocusEvent<HTMLElement>): void {
    if (isPointing() || event.currentTarget.matches(':focus:not(:focus-visible)')) {
        event.preventDefault();
    }
}
