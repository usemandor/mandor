import { describe, expect, it } from 'vitest';

import { composeText, type Pick, type TextChunk } from '../../src/text/compose-text.js';
import { textChunks } from '../../src/text/text-chunks.js';

function chunksOf(base: string, ours: string, theirs: string): TextChunk[] {
    return textChunks(base, ours, theirs) ?? [];
}

function composed(chunks: TextChunk[], ...picks: Pick[]): string {
    return composeText(chunks, (clash) => picks[clash] ?? 'ours');
}

describe('the stretches of a merged text', () => {
    it('gives each clash on its own and composes the side picked for each', () => {
        const chunks = chunksOf('a\nb\nc\nd\ne', 'a\nB\nc\nD\ne', 'a\nx\nc\ny\ne');

        expect(composed(chunks)).toBe('a\nB\nc\nD\ne');
        expect(composed(chunks, 'theirs', 'both')).toBe('a\nx\nc\nD\ny\ne');
    });

    it('leaves out of a clash what both sides wrote at its ends', () => {
        const chunks = chunksOf('{\n}', '{\n1\n2\n}', '{\n1\n3\n}');

        expect(chunks.filter((chunk) => 'ours' in chunk)).toEqual([{ ours: ['2'], theirs: ['3'] }]);
        expect(composed(chunks, 'both')).toBe('{\n1\n2\n3\n}');
    });

    it('joins edits that do not reach each other without asking, in either order', () => {
        expect(composed(chunksOf('a\nb\nc\nd', 'A\nb\nc\nd', 'a\nb\nc\nD'))).toBe('A\nb\nc\nD');
        expect(composed(chunksOf('a\nb\nc\nd', 'a\nb\nc\nd\ne', 'z\na\nb\nc\nd'))).toBe(
            'z\na\nb\nc\nd\ne',
        );
    });

    it('takes a text that was not there as no lines', () => {
        expect(composed(chunksOf('', '', 'a'))).toBe('a');
    });

    it('gives no stretches when what differs repeats past the budget', () => {
        const braces = Array.from({ length: 1100 }, () => '}').join('\n');

        expect(textChunks(`a\n${braces}\nb`, `c\n${braces}\nd`, `e\n${braces}\nf`)).toBeUndefined();
    });
});
