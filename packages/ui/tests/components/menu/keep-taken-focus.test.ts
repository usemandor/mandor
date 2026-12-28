import { afterEach, describe, expect, it } from 'vitest';

import { keepTakenFocus } from '../../../src/components/menu/keep-taken-focus.js';

function closing(): Event {
    const event = new Event('close', { cancelable: true });

    keepTakenFocus(event);

    return event;
}

afterEach(() => {
    document.body.replaceChildren();
});

describe('where the focus goes as a menu closes', () => {
    it('leaves it with what took it meanwhile', () => {
        const field = document.body.appendChild(document.createElement('input'));

        field.focus();

        expect(closing().defaultPrevented).toBe(true);
    });

    it('lets the menu give it back when nothing holds it', () => {
        expect(closing().defaultPrevented).toBe(false);
    });
});
