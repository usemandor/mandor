import { afterEach, describe, expect, it, vi } from 'vitest';

import { fieldTargetAt, selectionTargetAt } from '../../src/text-menu/text-target.js';

function placed(markup: string): Element {
    document.body.innerHTML = markup;

    return document.body.firstElementChild ?? document.body;
}

function select(element: Element): void {
    window.getSelection()?.selectAllChildren(element);
    // jsdom lays nothing out, so the range is told where it was drawn.
    Object.defineProperty(Range.prototype, 'getClientRects', {
        configurable: true,
        value: () => [{ left: 0, right: 40, top: 0, bottom: 20 }],
    });
}

afterEach(() => {
    Reflect.deleteProperty(Range.prototype, 'getClientRects');
    window.getSelection()?.removeAllRanges();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

describe('what the menu of a text offers over a place', () => {
    it.each([
        ['<input type="text">', ['cut', 'copy', 'paste', 'selectAll']],
        ['<textarea></textarea>', ['cut', 'copy', 'paste', 'selectAll']],
        ['<div contenteditable="plaintext-only"></div>', ['cut', 'copy', 'paste', 'selectAll']],
        ['<input readonly>', ['copy', 'selectAll']],
        ['<input type="password">', ['paste', 'selectAll']],
        ['<input type="password" readonly>', ['selectAll']],
    ])('offers its commands over %s', (markup, commands) => {
        expect(fieldTargetAt(placed(markup))?.commands).toEqual(commands);
    });

    it.each(['<input type="checkbox">', '<input disabled>', '<p>text</p>'])(
        'opens nothing over %s',
        (markup) => {
            expect(fieldTargetAt(placed(markup))).toBeNull();
        },
    );

    it('takes the focus of the field', () => {
        const field = placed('<input>');

        fieldTargetAt(field)?.take(null);

        expect(document.activeElement).toBe(field);
    });

    it('copies the selection outside a field, only where the pointer is on it', () => {
        select(placed('<p>read me</p>'));

        expect(selectionTargetAt({ x: 10, y: 10 })?.commands).toEqual(['copy']);
        expect(selectionTargetAt({ x: 90, y: 10 })).toBeNull();
        expect(selectionTargetAt(null)?.commands).toEqual(['copy']);
    });

    it('offers nothing with no selection', () => {
        placed('<p>read me</p>');

        expect(selectionTargetAt(null)).toBeNull();
    });
});
