import { describe, expect, it } from 'vitest';

import { fillerOf, resizedSections, type SectionBox } from '../../src/sidebar/resized-sections.js';

function box(id: string, height: number, open = true): SectionBox {
    return { fills: id === 'collections', height, id, min: 80, open };
}

const BOXES = [box('docs', 200), box('collections', 300), box('models', 150), box('extra', 100)];

describe('dragging the line between two sections', () => {
    it('grows the one it moves away from and keeps no height for the one that fills', () => {
        expect(resizedSections(BOXES, 0, 50)).toEqual({ docs: 250 });
        expect(resizedSections(BOXES, 1, 40)).toEqual({ models: 110 });
    });

    it('takes from the nearest open one and then from the next, none under its minimum', () => {
        expect(resizedSections(BOXES, 1, -300)).toEqual({ docs: 120, models: 450 });
        expect(resizedSections(BOXES, 2, 500)).toEqual({ extra: 80, models: 170 });
    });

    it('passes over the folded ones', () => {
        const boxes = [box('docs', 200), box('collections', 28, false), box('models', 150)];

        expect(resizedSections([...boxes, box('extra', 300)], 1, 30)).toEqual({
            docs: 230,
            models: 120,
        });
    });

    it('does nothing with no open section on one side', () => {
        const boxes = [box('docs', 28, false), box('collections', 300)];

        expect(resizedSections(boxes, 0, 40)).toEqual({});
        expect(resizedSections(boxes, 0, -40)).toEqual({});
    });
});

describe('the section that fills', () => {
    it('is the one that asks, and the last open one while it is folded', () => {
        expect(fillerOf(BOXES)).toBe('collections');
        expect(fillerOf([box('docs', 1), box('collections', 1, false), box('models', 1)])).toBe(
            'models',
        );
        expect(fillerOf([box('docs', 1, false)])).toBeUndefined();
    });
});
