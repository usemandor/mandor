import { useCallback, useEffect, useRef } from 'react';

/**
 * Moves the focus onto an element while it is active and hands it back when it stops being so:
 * when it goes, or the moment it says it is no longer active although it is still drawn, as the
 * palette does while it fades out.
 *
 * Whoever opened the palette was reading something; closing it puts them back there instead of at
 * the top of the window with the cursor lost. It answers the way to hand the focus back at once,
 * for whoever is about to do something that may put it elsewhere: handed back once, it is not
 * handed back again over that.
 */
export function useFocusReturn(id: string, active = true): () => void {
    const origin = useRef<Element | null>(null);
    const giveBack = useCallback(() => {
        const node = origin.current;

        origin.current = null;

        if (node instanceof HTMLElement) {
            node.focus();
        }
    }, []);

    useEffect(() => {
        if (!active) {
            return undefined;
        }

        origin.current = document.activeElement;

        document.getElementById(id)?.focus();

        return giveBack;
    }, [id, active, giveBack]);

    return giveBack;
}
