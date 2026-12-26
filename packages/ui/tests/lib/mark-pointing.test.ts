import { fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { isPointing, markPointing } from '../../src/lib/mark-pointing.js';

let stop: () => void;

beforeEach(() => {
    stop = markPointing();
});

afterEach(() => {
    stop();
});

describe('what the reader has in hand', () => {
    it('is the pointer from its press to the next key', () => {
        expect(isPointing()).toBe(false);

        fireEvent.pointerDown(document.body);

        expect(isPointing()).toBe(true);
        expect(document.documentElement).toHaveAttribute('data-pointing');

        fireEvent.keyDown(document.body, { key: 'Tab' });

        expect(isPointing()).toBe(false);
    });

    it.each([
        { ctrlKey: true, key: 's' },
        { key: 'Control' },
        { key: 'Meta' },
        { altKey: true, key: 'ArrowLeft' },
        { key: 'Escape' },
    ])('is still the pointer after the command $key', (command) => {
        fireEvent.pointerDown(document.body);
        fireEvent.keyDown(document.body, command);

        expect(isPointing()).toBe(true);
    });

    /** A layer that stops the press from going further still counts: it is heard on the way down. */
    it('hears a press a control keeps to itself', () => {
        const control = document.body.appendChild(document.createElement('button'));

        control.addEventListener('pointerdown', (event) => {
            event.stopPropagation();
        });
        fireEvent.pointerDown(control);
        control.remove();

        expect(isPointing()).toBe(true);
    });

    it('says nothing once it is stopped', () => {
        fireEvent.pointerDown(document.body);
        stop();

        expect(isPointing()).toBe(false);

        fireEvent.pointerDown(document.body);

        expect(isPointing()).toBe(false);
    });
});
