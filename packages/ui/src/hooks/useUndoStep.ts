import { useEffect, useEffectEvent, type KeyboardEvent, type RefObject } from 'react';

import { UNDO_OFFER_EVENT } from '../editor/edit-step.js';

/** Ctrl+Z, or Cmd+Z where the system has a Cmd: a step back, and not the step forward. */
function isUndoKey(event: KeyboardEvent): boolean {
    const held = event.ctrlKey || event.metaKey;

    return held && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'z';
}

/**
 * A step back the owner of a line may take over it, asked by the keys or by the Edit menu.
 * `onUndo` answers whether it took the step; one it leaves stays the history of the field.
 * What comes back takes the keys, and says whether they were taken.
 */
export function useUndoStep(
    line: RefObject<HTMLElement | null>,
    onUndo: () => boolean,
): (event: KeyboardEvent) => boolean {
    const offered = useEffectEvent((offer: Event) => {
        if (onUndo()) {
            offer.preventDefault();
        }
    });

    useEffect(() => {
        const node = line.current;
        const hear = (offer: Event): void => {
            offered(offer);
        };

        node?.addEventListener(UNDO_OFFER_EVENT, hear);

        return () => {
            node?.removeEventListener(UNDO_OFFER_EVENT, hear);
        };
    }, [line]);

    return (event) => {
        if (!isUndoKey(event) || !onUndo()) {
            return false;
        }

        event.preventDefault();

        return true;
    };
}
