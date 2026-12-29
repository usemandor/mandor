import { describe, expect, it, vi } from 'vitest';

import { makeRoomBelow } from '../../src/lib/make-room-below.js';

/** A field whose bottom edge stands where said, and the scroll asked of it. */
function fieldAt(bottom: number) {
    const field = document.createElement('div');
    const scrolled = vi.fn();

    field.getBoundingClientRect = () => new DOMRect(0, bottom - 100, 200, 100);
    field.scrollIntoView = scrolled;

    return { field, scrolled };
}

describe('room for a list under a field', () => {
    it('is made only when the list would not fit', () => {
        const low = fieldAt(window.innerHeight - 40);
        const high = fieldAt(120);

        makeRoomBelow(low.field);
        makeRoomBelow(high.field);
        makeRoomBelow(null);

        expect(low.scrolled).toHaveBeenCalledWith({ block: 'start' });
        expect(high.scrolled).not.toHaveBeenCalled();
    });
});
