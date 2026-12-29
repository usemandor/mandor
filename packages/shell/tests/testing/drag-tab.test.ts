import { holdDrag } from '@mandor/shell/testing';
import { afterEach, describe, expect, it } from 'vitest';

afterEach(() => {
    document.body.replaceChildren();
});

describe('lifting something to drag it', () => {
    /**
     * The view writes every style it reads off a tab onto the copy it drags, and a test document
     * pays the square of them for a picture it never paints.
     */
    it('lets the view read no style off what it lifts, and gives the window its own back', async () => {
        const source = document.createElement('div');
        const target = document.createElement('div');
        let read: number | undefined;

        document.body.append(source, target);
        source.addEventListener('dragstart', () => {
            read = window.getComputedStyle(source).length;
        });

        const held = await holdDrag(source, target);

        await held.release();

        expect(read).toBe(0);
        expect(window.getComputedStyle(source).length).toBeGreaterThan(0);
    });
});
