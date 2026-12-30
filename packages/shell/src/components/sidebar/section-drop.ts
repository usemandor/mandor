import type { DragEvent } from 'react';

import { moveSection, sectionOrder } from '../../sidebar/section-layout.js';

/** Which edge of a section a dragged title would land on. */
export type LandingSide = 'after' | 'before';

/** How many places past the section it is dropped on each edge stands. */
const PAST: Record<LandingSide, number> = { after: 1, before: 0 };

export function landingSideOf(event: DragEvent<HTMLElement>): LandingSide {
    const { height, top } = event.currentTarget.getBoundingClientRect();

    return event.clientY < top + height / 2 ? 'before' : 'after';
}

/** Lands the title dragged here before or after the section it was dropped on. */
export function landSection(carried: string, target: string, side: LandingSide): void {
    const others = sectionOrder().filter((id) => id !== carried);
    const at = others.indexOf(target);

    if (at !== -1) {
        moveSection(carried, at + PAST[side]);
    }
}
