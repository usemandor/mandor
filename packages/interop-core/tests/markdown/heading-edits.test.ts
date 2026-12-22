import { describe, expect, it } from 'vitest';

import { lowered } from '../../src/markdown/heading-edits.js';
import { edited } from '../../src/markdown/markdown-edits.js';
import { markdownTreeOf, nodesFrom, ofType } from '../../src/markdown/markdown-tree.js';

function allLowered(text: string): string {
    const headings = ofType(nodesFrom(markdownTreeOf(text)), 'heading');

    return edited(
        text,
        headings.flatMap((heading) => lowered(heading, text)),
    );
}

describe('taking a heading one level down', () => {
    it.each([
        ['# Uno', '## Uno'],
        ['##### Cinco ##', '###### Cinco ##'],
        ['###### Seis', '###### Seis'],
        ['Uno\n===', '## Uno'],
        ['Dos\n---', '### Dos'],
    ])('reads %j as %j', (text, expected) => {
        expect(allLowered(text)).toBe(expected);
    });

    it.each([
        ['uno\ndos\n===', '## uno dos'],
        ['uno  \r\n  dos\r\n===', '## uno dos'],
        ['uno\\\ndos\n===', '## uno dos'],
        ['> uno\n> dos\n> ===', '> ## uno dos'],
        ['- uno\n  dos\n  ===', '- ## uno dos'],
    ])('puts the words of %j on the one line it has', (text, expected) => {
        expect(allLowered(text)).toBe(expected);
    });

    it('keeps the marks its words end with, which would close it', () => {
        expect(allLowered('Usa C #\n===')).toBe('## Usa C # #');
        expect(allLowered('Usa C#\n===')).toBe('## Usa C#');
    });
});
