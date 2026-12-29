import { fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { setTextZoom, setWheelZoom, textZoom } from '../../src/lib/text-zoom.js';
import { listenForTextZoom } from '../../src/lib/text-zoom-input.js';

const stops: (() => void)[] = [];

/** An element that lets the reader resize the text, and a child to turn the wheel over. */
function listening(): HTMLElement {
    const element = document.body.appendChild(document.createElement('div'));
    const child = element.appendChild(document.createElement('p'));

    stops.push(listenForTextZoom(element));

    return child;
}

beforeEach(() => {
    setWheelZoom(true);
});

afterEach(() => {
    stops.splice(0).forEach((stop) => {
        stop();
    });
    document.body.replaceChildren();
    setWheelZoom(false);
});

describe('resizing the text from the wheel (text-zoom-input)', () => {
    /** Away from the reader is larger, the way every browser zooms a page. */
    it('enlarges the text a step for each notch away from the reader with the zoom key held', () => {
        const over = listening();

        fireEvent.wheel(over, { ctrlKey: true, deltaY: -100 });
        fireEvent.wheel(over, { ctrlKey: true, deltaY: -100 });

        expect(textZoom()).toBe(2);

        fireEvent.wheel(over, { ctrlKey: true, deltaY: 100 });

        expect(textZoom()).toBe(1);
    });

    /** A pinch on a trackpad arrives as dozens of turns of the wheel, each a sliver of a notch. */
    it('adds up the small turns of a pinch and takes a step each time they travel one', () => {
        const over = listening();

        for (let turn = 0; turn < 12; turn += 1) {
            expect(fireEvent.wheel(over, { ctrlKey: true, deltaY: -2.5 })).toBe(false);
        }

        expect(textZoom()).toBe(3);
    });

    it('starts the travel over when the pinch turns back', () => {
        const over = listening();

        fireEvent.wheel(over, { ctrlKey: true, deltaY: -8 });
        fireEvent.wheel(over, { ctrlKey: true, deltaY: 8 });

        expect(textZoom()).toBe(0);

        fireEvent.wheel(over, { ctrlKey: true, deltaY: 8 });

        expect(textZoom()).toBe(-1);
    });

    it('takes the command key of a Mac for the zoom key', () => {
        fireEvent.wheel(listening(), { deltaY: -100, metaKey: true });

        expect(textZoom()).toBe(1);
    });

    /** The editor under the pointer does not scroll, and the window does not zoom its interface. */
    it('keeps the wheel it resizes with from scrolling anything or zooming the window', () => {
        const over = listening();

        expect(fireEvent.wheel(over, { ctrlKey: true, deltaY: -100 })).toBe(false);
    });

    it('leaves a wheel without the zoom key, or with another key held too, to scroll', () => {
        const over = listening();

        expect(fireEvent.wheel(over, { deltaY: -100 })).toBe(true);
        expect(fireEvent.wheel(over, { ctrlKey: true, deltaY: -100, shiftKey: true })).toBe(true);
        expect(textZoom()).toBe(0);
    });

    /** Off by default: the wheel with the key held is left to whoever scrolls. */
    it('leaves every turn alone while the wheel is not allowed to zoom', () => {
        const over = listening();

        setWheelZoom(false);

        expect(fireEvent.wheel(over, { ctrlKey: true, deltaY: -100 })).toBe(true);
        expect(textZoom()).toBe(0);
    });

    /** The keys of the zoom are main's: it resets the window and tells the text to follow. */
    it('leaves the zero with the zoom key to the window', () => {
        const over = listening();

        setTextZoom(4);

        expect(fireEvent.keyDown(over, { code: 'Digit0', ctrlKey: true, key: '0' })).toBe(true);
        expect(textZoom()).toBe(4);
    });

    it('hears nothing once it stops listening', () => {
        const over = listening();

        stops.splice(0).forEach((stop) => {
            stop();
        });
        fireEvent.wheel(over, { ctrlKey: true, deltaY: -100 });

        expect(textZoom()).toBe(0);
    });
});
