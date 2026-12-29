import { useEffect, useEffectEvent } from 'react';

import {
    fieldTargetAt,
    type Point,
    selectionTargetAt,
    type TextTarget,
} from '../text-menu/text-target.js';

/** Where the menu of a text was asked for; `pointed` is false when a key asked. */
export type TextMenuRequest = { target: TextTarget; at: Point; pointed: boolean };

/**
 * Hears every request for a menu in the window. A field takes it ahead of whatever holds it, so
 * the rename box of a row opens the menu of text; a selection outside any field takes only what
 * no menu of its own claimed.
 */
export function useTextMenuRequest(open: (request: TextMenuRequest) => void): void {
    const ask = useEffectEvent((event: MouseEvent, target: TextTarget) => {
        const pointed = event.button === 2 || event.ctrlKey;

        event.preventDefault();
        event.stopPropagation();
        open({ target, at: { x: event.clientX, y: event.clientY }, pointed });
    });

    useEffect(() => {
        const overField = (event: MouseEvent): void => {
            const element = event.target;
            const target = element instanceof Element ? fieldTargetAt(element) : null;

            if (target !== null) {
                ask(event, target);
            }
        };

        const overSelection = (event: MouseEvent): void => {
            const pointed = event.button === 2 || event.ctrlKey;
            const point = pointed ? { x: event.clientX, y: event.clientY } : null;
            const target = event.defaultPrevented ? null : selectionTargetAt(point);

            if (target !== null) {
                ask(event, target);
            }
        };

        window.addEventListener('contextmenu', overField, true);
        window.addEventListener('contextmenu', overSelection);

        return () => {
            window.removeEventListener('contextmenu', overField, true);
            window.removeEventListener('contextmenu', overSelection);
        };
    }, []);
}
