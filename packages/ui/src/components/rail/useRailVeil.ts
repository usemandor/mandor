import { useCallback, type PointerEvent, type RefObject } from 'react';

type RailVeil = {
    onPointerLeave: () => void;
    onPointerOver: (event: PointerEvent<HTMLElement>) => void;
};

/** Puts the veil under a button. It lands without travelling when it was off: it appears there. */
function placeVeil(veil: HTMLElement, y: number): void {
    if (veil.dataset['on'] === undefined) {
        veil.dataset['instant'] = '';
        veil.dataset['y'] = `${String(y)}px`;
        // Reading the layout makes the jump count as done before the travel is allowed again.
        veil.getBoundingClientRect();
        delete veil.dataset['instant'];
        veil.dataset['on'] = '';

        return;
    }

    veil.dataset['y'] = `${String(y)}px`;
}

/**
 * The veil of the pointer: one square behind the buttons that travels from the one the pointer
 * left to the one it entered, instead of each button painting its own. The position is written to
 * the veil's own attribute and the stylesheet moves it, so a pointer crossing the rail costs no
 * render. Leaving the rail turns it off.
 */
export function useRailVeil(ref: RefObject<HTMLSpanElement | null>): RailVeil {
    const onPointerOver = useCallback(
        (event: PointerEvent<HTMLElement>) => {
            const veil = ref.current;
            const target = event.target;

            if (veil === null || !(target instanceof Element)) {
                return;
            }

            const button = target.closest('button');

            if (button === null || !event.currentTarget.contains(button)) {
                return;
            }

            // A button that is off does not answer the pointer.
            if (button.getAttribute('aria-disabled') === 'true') {
                veil.removeAttribute('data-on');

                return;
            }

            placeVeil(veil, button.offsetTop);
        },
        [ref],
    );
    const onPointerLeave = useCallback(() => {
        ref.current?.removeAttribute('data-on');
    }, [ref]);

    return { onPointerLeave, onPointerOver };
}
