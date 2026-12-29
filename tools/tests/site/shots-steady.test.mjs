import { describe, expect, it } from 'vitest';

import { differingPixels } from '../../site/shots/pixels.mjs';
import { STEADY_VALUES, steadyText } from '../../site/shots/steady.mjs';

function steadied(text, values = STEADY_VALUES) {
    return steadyText(text, {}, values);
}

describe('holding the texts of a picture still', () => {
    it('rewrites how long something took', () => {
        expect(steadied('200 OK · 37 ms')).toBe('200 OK · 14 ms');
    });

    it('rewrites the hour and the time of day', () => {
        expect(steadied('18:03:11.482 · 6:03 PM')).toBe('10:42:39.120 · 10:42 AM');
    });

    /** A language writes the half of the day or leaves it out, and the picture follows it. */
    it('keeps the hour written as its language writes it', () => {
        expect(steadied('hoy, 23:37')).toBe('hoy, 10:42');
        expect(steadied('hoy, 11:37 p.\u00a0m.')).toBe('hoy, 10:42 a. m.');
    });

    it('rewrites an id made on the spot', () => {
        expect(steadied('id 0b7c1a52-9d3f-4f6a-8c21-5e9a4b7d2f10')).toBe(
            'id 7e0f768e-abe0-436d-9b28-49c1b2d3e4f5',
        );
    });

    it('leaves an address with its port as it is', () => {
        expect(steadied('http://127.0.0.1:40/orders')).toBe('http://127.0.0.1:40/orders');
    });

    it('takes the values of a scene in turn, over its own list', () => {
        const values = { ...STEADY_VALUES, ms: ['1 ms', '2 ms'] };

        expect(steadied('9 ms, 8 ms, 7 ms', values)).toBe('1 ms, 2 ms, 1 ms');
    });
});

describe('telling two pictures apart', () => {
    const base = [10, 10, 10, 255, 200, 200, 200, 255];

    it('does not count a pixel that moved within the margin', () => {
        expect(differingPixels(base, [18, 10, 10, 255, 200, 200, 192, 255], 8)).toBe(0);
    });

    it('counts each pixel with a channel past the margin', () => {
        expect(differingPixels(base, [19, 10, 10, 255, 200, 200, 200, 246], 8)).toBe(2);
    });
});
