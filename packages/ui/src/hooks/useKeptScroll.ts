import { useLayoutEffect, type RefObject } from 'react';

import { keepScroll, type ScrollPlaces } from '../lib/kept-scroll.js';
import type { ViewMemory } from '../lib/view-memory.js';

/**
 * Finds again where the boxes drawn under `view` were scrolled to, the one of `view` included,
 * once their view is back. `place` tells this view apart from the others the memory keeps;
 * without a memory nothing is kept.
 */
export function useKeptScroll(
    view: RefObject<HTMLElement | null>,
    memory: ViewMemory | null,
    place: string,
): void {
    // A layout effect, so a box is never seen at its start first. It runs after those of what is
    // drawn under it, which have then attached to their scroller.
    useLayoutEffect(() => {
        const root = view.current;

        if (root === null || memory === null) {
            return undefined;
        }

        const places: ScrollPlaces = new Map();

        return keepScroll(root, memory.read(`scroll:${place}`, places));
    }, [memory, place, view]);
}
