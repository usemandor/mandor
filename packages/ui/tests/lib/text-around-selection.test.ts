import { afterEach, describe, expect, it } from 'vitest';

import { textAroundSelection } from '../../src/lib/text-around-selection.js';

function lineWith(text: string): HTMLElement {
    const line = document.body.appendChild(document.createElement('span'));

    line.textContent = text;

    return line;
}

function select(line: HTMLElement, start: number, end: number): void {
    const range = document.createRange();
    const node = line.firstChild ?? line;

    range.setStart(node, start);
    range.setEnd(node, end);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
}

afterEach(() => {
    window.getSelection()?.removeAllRanges();
    document.body.replaceChildren();
});

describe('the line around a paste', () => {
    it('leaves out what is selected, which the paste would replace', () => {
        const line = lineWith('http://old/path');

        select(line, 7, 10);

        expect(textAroundSelection(line)).toEqual({ head: 'http://', tail: '/path' });
    });

    it('splits at the caret', () => {
        const line = lineWith('ab');

        select(line, 1, 1);

        expect(textAroundSelection(line)).toEqual({ head: 'a', tail: 'b' });
    });

    it('takes the end of the line when the caret is not in it', () => {
        expect(textAroundSelection(lineWith('abc'))).toEqual({ head: 'abc', tail: '' });
    });
});
