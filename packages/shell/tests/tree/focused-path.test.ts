import { afterEach, describe, expect, it } from 'vitest';

import { focusedPathOf } from '../../src/tree/focused-path.js';

/** A line of a tree as the lateral draws it: the tree item, inside the box holding its path. */
function lineOf(path: string): HTMLElement {
    const box = document.createElement('div');
    const line = document.createElement('div');

    box.setAttribute('data-path', path);
    line.setAttribute('role', 'treeitem');
    box.appendChild(line);
    document.body.appendChild(box);

    return line;
}

afterEach(() => {
    document.body.replaceChildren();
});

describe('where a keypress stands (focusedPathOf)', () => {
    it('is the line of the tree it came from', () => {
        expect(focusedPathOf(lineOf('pedidos'))).toBe('pedidos');
        expect(focusedPathOf(null)).toBeNull();
    });

    /** Alt and an arrow inside the rename field move the caret, never the node around it. */
    it('is nowhere when the key comes from a field inside the line', () => {
        const field = document.createElement('span');

        field.setAttribute('role', 'textbox');
        lineOf('pedidos').appendChild(field);

        expect(focusedPathOf(field)).toBeNull();
    });
});
