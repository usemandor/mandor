import { afterEach, describe, expect, it, vi } from 'vitest';

import { caretOffsetIn } from '@mandor/ui';

import { completeVariable } from '../src/lib/complete-variable.js';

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

describe('closing the variable being written', () => {
    it('closes the open braces with the name picked', () => {
        const node = field('wss://{{ho');

        completeVariable(node, 'host');

        expect(node.textContent).toBe('wss://{{host}}');
    });

    it('closes the braces written after an even run of backslashes', () => {
        const node = field('C:\\\\{{di');

        completeVariable(node, 'dir');

        expect(node.textContent).toBe('C:\\\\{{dir}}');
    });

    it('leaves the caret right after the closed token', () => {
        const node = field('wss://{{ho');

        completeVariable(node, 'host');

        expect(caretOffsetIn(node)).toBe(node.textContent.length);
    });

    /** Written by the browser, the completion is a step Ctrl+Z takes back. */
    it('writes the token through the browser, over the open braces', () => {
        const node = field('wss://{{ho');
        const execCommand = vi.fn(() => true);

        Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });

        expect(completeVariable(node, 'host')).toBe(true);
        expect(execCommand).toHaveBeenCalledWith('insertText', false, '{{host}}');
        expect(document.getSelection()?.toString()).toBe('{{ho');
    });

    it('does nothing when no opening waits', () => {
        const node = field('wss://plain');

        completeVariable(node, 'host');

        expect(node.textContent).toBe('wss://plain');
    });

    /** The opening that closed before stays as it is; only the tail is replaced. */
    it('replaces only the tail after the last opening', () => {
        const node = field('{{host}} and {{to');

        completeVariable(node, 'token');

        expect(node.textContent).toBe('{{host}} and {{token}}');
    });

    /** The field draws the close in advance: completing swaps the name, never doubles it. */
    it('replaces the name and keeps the close that was already drawn', () => {
        const node = field('{{de}}');

        completeVariable(node, 'deviceType', 4);

        expect(node.textContent).toBe('{{deviceType}}');
        expect(caretOffsetIn(node)).toBe(14);
    });

    it('swaps the whole variable when the caret stands inside a written one', () => {
        const node = field('{{abase_url}}/path');

        completeVariable(node, 'api', 3);

        expect(node.textContent).toBe('{{api}}/path');
        expect(caretOffsetIn(node)).toBe(7);
    });

    it('keeps what follows when the nearest close belongs to something else', () => {
        const node = field('{{a and {{host}}');

        completeVariable(node, 'api', 3);

        expect(node.textContent).toBe('{{api}} and {{host}}');
    });
});
