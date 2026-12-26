import { useLayoutEffect } from 'react';

const VEILED = 'data-veiled';

/** The dialogs that cover the window now: an alert opens over the dialog it asks about. */
let veils = 0;

function veil(): () => void {
    veils += 1;
    document.documentElement.setAttribute(VEILED, '');

    return () => {
        veils -= 1;
        document.documentElement.toggleAttribute(VEILED, veils > 0);
    };
}

/**
 * Says on the root of the window that a dialog covers it, for what floats outside the dialog to
 * know. It is said and not looked for: a rule of the sheets that asked the window whether it holds
 * a dialog would have all of it styled again each time anything is drawn.
 */
export function useWindowVeil(open: boolean): void {
    useLayoutEffect(() => {
        if (!open) {
            return undefined;
        }

        return veil();
    }, [open]);
}
