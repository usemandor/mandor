import type { KeyboardEvent } from 'react';

/** Where each key sends the focus, by its place among the buttons of the list. */
const STEPS = new Map<string, (index: number, last: number) => number>([
    ['ArrowDown', (index, last) => Math.min(index + 1, last)],
    ['ArrowUp', (index) => Math.max(index - 1, 0)],
    ['End', (_, last) => last],
    ['Home', () => 0],
]);

/** Up and down walk what can be pressed in the card: the rows that lead somewhere and retry. */
export function walkQueue(event: KeyboardEvent<HTMLElement>): void {
    const step = STEPS.get(event.key);
    const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>('button')];
    const index = buttons.findIndex((button) => button === event.target);

    if (step === undefined || index === -1) {
        return;
    }

    event.preventDefault();
    buttons[step(index, buttons.length - 1)]?.focus();
}
