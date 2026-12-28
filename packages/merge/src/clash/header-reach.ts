import { composeText, type TextChunk } from '../text/compose-text.js';

const SIDES = ['ours', 'theirs'] as const;

/** The line that closes the header of a document, `-1` in one with no header. */
function headerEnd(lines: readonly string[]): number {
    const [first] = lines;

    if (first !== '---') {
        return -1;
    }

    return lines.indexOf('---', 1);
}

/** The clashes that start inside the header the document has with one side kept in all. */
function reachedWith(chunks: readonly TextChunk[], side: 'ours' | 'theirs'): number[] {
    const end = headerEnd(composeText(chunks, () => side).split('\n'));
    const reached: number[] = [];
    let line = 0;
    let clash = 0;

    for (const chunk of chunks) {
        if ('lines' in chunk) {
            line += chunk.lines.length;
            continue;
        }

        if (line <= end) {
            reached.push(clash);
        }

        line += chunk[side].length;
        clash += 1;
    }

    return reached;
}

/**
 * Which clashes of a document touch its header on either side, by their number. Both sides kept
 * one after the other would say a key of the header twice, which no header can.
 */
export function clashesInHeader(chunks: readonly TextChunk[]): Set<number> {
    return new Set(SIDES.flatMap((side) => reachedWith(chunks, side)));
}
