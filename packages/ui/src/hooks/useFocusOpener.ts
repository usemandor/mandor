import { useState } from 'react';

/**
 * What holds the focus now or, while that is a line of a menu that is closing, the trigger of
 * that menu, which outlives it. It climbs: the trigger of a submenu is itself a line of a menu.
 */
function focusOpener(): HTMLElement | null {
    let held = document.activeElement;
    let menu = held?.closest("[role='menu']");

    while (menu !== null && menu !== undefined) {
        held = document.getElementById(menu.getAttribute('aria-labelledby') ?? '');
        menu = held?.closest("[role='menu']");
    }

    return held instanceof HTMLElement && held !== document.body ? held : null;
}

/** Held weakly: a layer that stays mounted for hours keeps no element that left the page. */
function openerRef(): WeakRef<HTMLElement> | null {
    const opener = focusOpener();

    return opener === null ? null : new WeakRef(opener);
}

/**
 * Where the focus goes back to when a layer that no trigger opened leaves. It is read while the
 * layer first renders open: a menu line that opened it is gone from the page by the next effect.
 */
export function useFocusOpener(open: boolean): WeakRef<HTMLElement> | null {
    const [held, setHeld] = useState(() => ({ open, opener: open ? openerRef() : null }));

    if (held.open !== open) {
        setHeld({ open, opener: open ? openerRef() : held.opener });
    }

    return held.opener;
}
