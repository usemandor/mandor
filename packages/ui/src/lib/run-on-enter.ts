import type { KeyboardEvent } from 'react';

import { isComposing } from './is-composing.js';

/**
 * The keys of a one-line field in a short form: Enter does what the main button of the form does.
 * The Enter that takes a word an input method proposes is still writing, and does nothing here.
 */
export function runOnEnter(run: () => void): (event: KeyboardEvent) => void {
    return (event) => {
        if (event.key === 'Enter' && !isComposing(event)) {
            run();
        }
    };
}
