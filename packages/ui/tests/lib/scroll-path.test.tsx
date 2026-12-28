import { describe, expect, it } from 'vitest';

import { boxAt, scrollPathOf } from '../../src/lib/scroll-path.js';

function view(): HTMLElement {
    const root = document.createElement('div');

    root.innerHTML =
        '<section></section><div data-part="table"></div>' +
        '<div data-part="page"><div data-part="table"></div><div data-part="table"></div></div>';

    return root;
}

describe('the way to a box that scrolls', () => {
    it('leads to the same box once the view is drawn anew', () => {
        const root = view();
        const second = root.querySelectorAll('[data-part="table"]')[2];

        const path = second === undefined ? '' : scrollPathOf(root, second);
        const again = view();

        expect(boxAt(again, path)).toBe(again.querySelectorAll('[data-part="table"]')[2]);
    });

    it('is empty for the box of the view itself', () => {
        const root = view();

        expect(scrollPathOf(root, root)).toBe('');
        expect(boxAt(root, '')).toBe(root);
    });

    it('leads nowhere while the box is not drawn', () => {
        const root = view();
        const table = root.querySelector('[data-part="page"] > div');
        const path = table === null ? '' : scrollPathOf(root, table);

        expect(boxAt(document.createElement('div'), path)).toBeNull();
    });
});
