import { commonEnds } from './common-ends.js';
import { healSeams } from './json-commas.js';

/** A stretch both sides agree on, or one each side wrote its own way. */
export type TextChunk =
    | { lines: string[] }
    | {
          ours: string[];
          theirs: string[];
          /** Only in a text that is JSON: whether the two sides still read one after the other. */
          json?: { both: boolean } | undefined;
      };

/** A stretch each side wrote its own way. */
export type ClashChunk = Extract<TextChunk, { ours: string[] }>;

/** Which side of a stretch is kept. `both` is ours and then theirs. */
export type Pick = 'ours' | 'theirs' | 'both';

/** The sides of a clash each pick keeps, in the order they are written. */
const KEPT: Record<Pick, readonly ('ours' | 'theirs')[]> = {
    ours: ['ours'],
    theirs: ['theirs'],
    both: ['ours', 'theirs'],
};

/** One by one: a stretch of a long text does not fit in the arguments of one call. */
function keep(lines: string[], more: readonly string[]): void {
    for (const line of more) {
        lines.push(line);
    }
}

/** Where a clash of JSON that cannot keep both is asked to, it keeps ours. */
function pickIn(chunk: ClashChunk, asked: Pick): Pick {
    return asked === 'both' && chunk.json?.both === false ? 'ours' : asked;
}

/** Writes a clash and says where in the text the comma between two entries may now be wrong. */
function writeClash(lines: string[], chunk: ClashChunk, asked: Pick): number[] {
    const seams = [lines.length];

    for (const side of KEPT[pickIn(chunk, asked)]) {
        keep(lines, chunk[side]);
        seams.push(lines.length);
    }

    return chunk.json === undefined ? [] : seams;
}

/**
 * The text the chunks make with a side kept in each clash, `pickOf` saying which, by the number
 * of the clash in the order they come. In JSON the commas where the stretches meet are set right.
 */
export function composeText(chunks: readonly TextChunk[], pickOf: (clash: number) => Pick): string {
    const lines: string[] = [];
    const seams: number[] = [];
    let clash = 0;

    for (const chunk of chunks) {
        if ('lines' in chunk) {
            keep(lines, chunk.lines);
            continue;
        }

        seams.push(...writeClash(lines, chunk, pickOf(clash++)));
    }

    healSeams(lines, seams);

    return lines.join('\n');
}

/** A clash keeps only what differs: what both wrote at its ends is part of the text. */
export function trimmed(ours: string[], theirs: string[]): TextChunk[] {
    const { head, tail } = commonEnds([ours, theirs]);

    return [
        { lines: ours.slice(0, head) },
        {
            ours: ours.slice(head, ours.length - tail),
            theirs: theirs.slice(head, theirs.length - tail),
        },
        { lines: ours.slice(ours.length - tail) },
    ];
}
