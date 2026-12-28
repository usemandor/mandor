import type { MouseEvent } from 'react';

import { useHoverGrace, type HoverGrace } from './useHoverGrace.js';

/** What the hover reads of a move of the pointer: the field that heard it and what it came over. */
type PointerMove = Pick<MouseEvent<HTMLElement>, 'currentTarget' | 'target'>;

/**
 * How long the pointer has to rest on a token before its panel comes up, the same wait every
 * tooltip of the window takes. A panel that opens on contact opens while the pointer is still
 * travelling, over whatever the reader was reaching for.
 */
const OPEN_DELAY_MS = 400;

/** What makes a painted token one the panel opens for. */
const TOKEN = '[data-variable], [data-path-param]';

export type VariableHover = HoverGrace & {
    onPointerOut: (event: PointerMove) => void;
    onPointerOver: (event: PointerMove) => void;
    /** Opens a token now, asked for by the keyboard: its panel takes the focus. */
    openFocused: (token: HTMLElement) => boolean;
};

/**
 * The token under a move of the pointer. A panel the field opened is inside it in the tree of
 * components and outside it on screen: what moves over the panel is not over a token of the line.
 */
function tokenUnder({ currentTarget, target }: PointerMove): HTMLElement | null {
    const element = target as HTMLElement;

    return currentTarget.contains(element) ? element.closest<HTMLElement>(TOKEN) : null;
}

/**
 * Which token of a field the pointer is on, with the grace around it. The token is found by the
 * `data-variable` or the `data-path-param` a painted token carries.
 */
export function useVariableHover(): VariableHover {
    const { controls, hover } = useHoverGrace();

    function show(found: HTMLElement, focus: boolean): boolean {
        const param = found.dataset['pathParam'];
        const name = param ?? found.dataset['variable'];

        if (name === undefined) {
            return false;
        }

        // The rect is read when the panel opens, never when the pointer arrived: the line
        // underneath goes on being typed into while the wait runs.
        controls.show({
            focus,
            name,
            param: param !== undefined,
            rect: found.getBoundingClientRect(),
        });

        return true;
    }

    function onPointerOver(event: PointerMove): void {
        const found = tokenUnder(event);

        if (found === null || controls.held()) {
            return;
        }

        // A panel already up has paid the wait: reading along a line of tokens is one gesture,
        // and stopping to wait at each of them would read as the panel lagging behind.
        if (controls.showing()) {
            hover.cancel();
            show(found, false);

            return;
        }

        controls.after(OPEN_DELAY_MS, () => {
            show(found, false);
        });
    }

    function onPointerOut(event: PointerMove): void {
        if (tokenUnder(event) !== null) {
            hover.schedule();
        }
    }

    function openFocused(token: HTMLElement): boolean {
        hover.cancel();

        return show(token, true);
    }

    return { ...hover, onPointerOut, onPointerOver, openFocused };
}
