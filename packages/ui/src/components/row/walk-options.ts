import type { KeyboardEvent } from 'react';

/** Where each key sends the focus, by its place among what is walked. */
const STEPS = new Map<string, (index: number, last: number) => number>([
    ['ArrowDown', (index, last) => Math.min(index + 1, last)],
    ['ArrowUp', (index) => Math.max(index - 1, 0)],
    ['End', (_, last) => last],
    ['Home', () => 0],
]);

/**
 * A key handler that walks the focus along what the selector finds inside the list, and nothing
 * else: selection and focus are two different things, and a row opens only when it is taken.
 */
export function walkWithin(selector: string): (event: KeyboardEvent<HTMLElement>) => void {
    return (event) => {
        const step = STEPS.get(event.key);
        const stops = [...event.currentTarget.querySelectorAll<HTMLElement>(selector)];
        const index = stops.findIndex((stop) => stop === event.target);

        if (step === undefined || index === -1) {
            return;
        }

        event.preventDefault();
        stops[step(index, stops.length - 1)]?.focus();
    };
}

/** Walks the rows of a list of options. */
export const walkOptions = walkWithin('[role="option"]');
