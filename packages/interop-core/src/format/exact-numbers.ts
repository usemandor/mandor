import { isRecord } from '../ir/is-record.js';
import { lossyNumbersOf } from './lossy-numbers.js';

/** A text a parser can read whole, and the way back to the digits it holds other numbers for. */
export type NumberMask = {
    text: string;
    /** The literal a number stands for; none when it is a number of the text. */
    literalOf: (value: number) => string | undefined;
    /**
     * What was read from the masked text, its digits back: in every text, and a number that stood
     * for one is the text of it, since no number holds it.
     */
    restore: <T>(read: T) => T;
};

/** A stand-in is a block of seven digits and eight that number it: fifteen, exact in a double. */
const FIRST_BLOCK = 9_000_000;
const BLOCKS = /(?=(9\d{6}))/gu;

/** The first block no text of the document holds, so nothing genuine reads as a stand-in. */
function freeBlock(texts: readonly string[]): string {
    const taken = new Set<string>();

    for (const text of texts) {
        for (const [, block] of text.matchAll(BLOCKS)) {
            taken.add(String(block));
        }
    }

    let block = FIRST_BLOCK;

    while (taken.has(String(block))) {
        block += 1;
    }

    return String(block);
}

/**
 * The text with each number a double cannot hold replaced by one that stands for it, so that a
 * parser carries it whole. The mask is of this text and of this read: nothing is kept.
 */
export function maskNumbers(text: string): NumberMask {
    const { numbers, said } = lossyNumbersOf(text);

    if (numbers.length === 0) {
        return { text, literalOf: () => undefined, restore: (read) => read };
    }

    const block = freeBlock([text, ...said]);
    const literals = new Map<string, string>();
    const standIns = new Map<string, string>();
    const pieces: string[] = [];
    let from = 0;

    for (const { at, literal } of numbers) {
        // The sign stays where it is written: the digits are what is stood for.
        const digits = literal.replace(/^-/u, '');
        const standIn = standIns.get(digits) ?? `${block}${String(standIns.size).padStart(8, '0')}`;

        standIns.set(digits, standIn);
        literals.set(standIn, digits);
        pieces.push(
            text.slice(from, at),
            literal.slice(0, literal.length - digits.length),
            standIn,
        );
        from = at + literal.length;
    }

    pieces.push(text.slice(from));

    return { text: pieces.join(''), ...wayBack(literals, block) };
}

function wayBack(
    literals: ReadonlyMap<string, string>,
    block: string,
): Pick<NumberMask, 'literalOf' | 'restore'> {
    const standIn = new RegExp(`${block}\\d{8}`, 'gu');

    function literalOf(value: number): string | undefined {
        const digits = literals.get(String(Math.abs(value)));

        return digits === undefined ? undefined : `${value < 0 ? '-' : ''}${digits}`;
    }

    function textBack(text: string): string {
        return text.replaceAll(standIn, (found) => literals.get(found) ?? found);
    }

    function restored(value: unknown): unknown {
        if (typeof value === 'string') {
            return textBack(value);
        }

        if (typeof value === 'number') {
            return literalOf(value) ?? value;
        }

        if (Array.isArray(value)) {
            return value.map(restored);
        }

        if (!isRecord(value)) {
            return value;
        }

        return Object.fromEntries(
            Object.entries(value).map(([key, each]) => [textBack(key), restored(each)]),
        );
    }

    return { literalOf, restore: <T>(read: T) => restored(read) as T };
}
