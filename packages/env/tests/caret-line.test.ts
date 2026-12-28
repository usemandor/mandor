import { placeCaretAt } from '@mandor/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { hasLineBeyond } from '../src/components/key-value/caret-line.js';

const LINE = 16;

/** Three lines of text with the caret on one of them: jsdom lays nothing out. */
function caretOn(line: number, height = LINE): HTMLElement {
    const node = document.createElement('span');

    node.textContent = 'uno dos tres';
    document.body.append(node);
    placeCaretAt(node, 2);

    vi.spyOn(node, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 80, 3 * LINE));
    vi.spyOn(node, 'scrollHeight', 'get').mockReturnValue(3 * LINE);
    Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
        configurable: true,
        value: () => new DOMRect(0, 100 + line * LINE, 0, height),
    });

    return node;
}

describe('the lines beyond the caret', () => {
    afterEach(() => {
        Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
        document.body.replaceChildren();
        vi.restoreAllMocks();
    });

    it.each([
        ['the first', 0, false, true],
        ['the middle one', 1, true, true],
        ['the last', 2, true, false],
    ])('from %s', (_name, line, above, below) => {
        const node = caretOn(line);

        expect(hasLineBeyond(node, -1)).toBe(above);
        expect(hasLineBeyond(node, 1)).toBe(below);
    });

    it('are none where nothing is measured', () => {
        expect(hasLineBeyond(caretOn(1, 0), 1)).toBe(false);
    });

    it('are none for a caret that stands elsewhere', () => {
        const node = caretOn(1);

        document.getSelection()?.removeAllRanges();

        expect(hasLineBeyond(node, 1)).toBe(false);
    });
});
