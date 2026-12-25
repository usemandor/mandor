import type { KeyboardEvent } from 'react';

/** How far along the stops of a line each arrow goes. */
const STEPS: ReadonlyMap<string, number> = new Map([
    ['ArrowLeft', -1],
    ['ArrowRight', 1],
]);

/** The stops of a line: the line itself, then the controls written in it but its checkbox. */
function stopsOf(row: HTMLElement): HTMLElement[] {
    return [row, ...row.querySelectorAll<HTMLElement>('button:not([role="checkbox"])')];
}

/**
 * Walks from a line of a flat list into its controls and back with the side arrows, which have
 * nothing to fold there. True when the key was one of its own.
 */
export function walkRow(event: KeyboardEvent<HTMLElement>): boolean {
    const step = STEPS.get(event.key);
    const stops = stopsOf(event.currentTarget);
    const at = stops.findIndex((stop) => stop === event.target);
    const next = step === undefined || at < 0 ? undefined : stops[at + step];

    if (next === undefined) {
        return false;
    }

    event.preventDefault();
    next.focus();

    return true;
}
