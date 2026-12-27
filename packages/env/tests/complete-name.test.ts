import { caretOffsetIn } from '@mandor/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { completeName } from '../src/lib/complete-name.js';

afterEach(() => {
    document.body.replaceChildren();
    Reflect.deleteProperty(document, 'execCommand');
});

function field(text: string): HTMLSpanElement {
    const node = document.createElement('span');

    node.append(document.createTextNode(text));
    document.body.append(node);

    return node;
}

describe('taking a suggested name', () => {
    it('writes it over what was typed, with the caret after it', () => {
        const node = field('cont');

        expect(completeName(node, 'Content-Type')).toBe(false);
        expect(node.textContent).toBe('Content-Type');
        expect(caretOffsetIn(node)).toBe('Content-Type'.length);
    });

    /** Written by the browser, the name is a step Ctrl+Z takes back. */
    it('goes through the browser, over the whole text', () => {
        const node = field('cont');
        const execCommand = vi.fn(() => true);

        Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });

        expect(completeName(node, 'Content-Type')).toBe(true);
        expect(execCommand).toHaveBeenCalledWith('insertText', false, 'Content-Type');
        expect(document.getSelection()?.toString()).toBe('cont');
    });
});
