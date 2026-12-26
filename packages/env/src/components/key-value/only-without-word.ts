import type { SyntheticEvent } from 'react';

/** What a word put away for lack of room still measures: one pixel, for whoever listens. */
const PUT_AWAY = 1;

/** Keeps the tooltip of a command shut while the command says its word: it would repeat it. */
export function onlyWithoutWord(event: SyntheticEvent<HTMLElement>): void {
    const word = event.currentTarget.querySelector('[data-part="key-value-word"]');

    if (word !== null && word.clientWidth > PUT_AWAY) {
        event.preventDefault();
    }
}
