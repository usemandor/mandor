import type { ChangeDiffPart, ConflictDetail, ConflictRow } from '@mandor/ipc';

/** What the app calls what a file writes in the words of the program. */
export type KindWords = {
    /** What the key of a kind is called. */
    label: string;
    word: (value: string) => string;
};

/** A line as a part holds it. */
type Line = { text: string; mark?: unknown };

type Say = (text: string, words: KindWords) => string;

function theValue(text: string, words: KindWords): string {
    return words.word(text);
}

/** Where a file came from is a map: only the line of its kind is one of our words. */
function theKindLine(text: string, words: KindWords): string {
    const value = /^kind: (.+)$/.exec(text)?.[1];

    return value === undefined ? text : `${words.label}: ${words.word(value)}`;
}

/** The parts that write our own words, by name. What a person wrote is never touched. */
const SAID = new Map<string, Say>([
    ['kind', theValue],
    ['transport', theValue],
    ['origin', theKindLine],
    ['importOrigin', theKindLine],
]);

/** A line with its word; the span that differed goes with the text it was of. */
function sayLine<L extends Line>(part: string, line: L, words: KindWords): L {
    const text = SAID.get(part)?.(line.text, words) ?? line.text;

    if (text === line.text) {
        return line;
    }

    const said = { ...line, text };

    delete said.mark;

    return said;
}

/** A comparison with our own words as the app says them. */
export function sayDiff(parts: readonly ChangeDiffPart[], words: KindWords): ChangeDiffPart[] {
    return parts.map((part) => ({
        ...part,
        rows: part.rows.map((row) => {
            const line = sayLine(part.name, row.line, words);

            if (line === row.line) {
                return row;
            }

            const said = { ...row, line };

            delete said.mark;

            return said;
        }),
    }));
}

function sayRow(part: string, row: ConflictRow, words: KindWords): ConflictRow {
    if ('line' in row) {
        return { ...row, line: sayLine(part, row.line, words) };
    }

    return {
        ...row,
        ours: row.ours.map((line) => sayLine(part, line, words)),
        theirs: row.theirs.map((line) => sayLine(part, line, words)),
    };
}

/** A clash with our own words as the app says them, its blocks and what will be written. */
export function sayClash(detail: ConflictDetail, words: KindWords): ConflictDetail {
    return {
        ...detail,
        parts: detail.parts.map((part) => ({
            ...part,
            rows: part.rows.map((row) => sayRow(part.name, row, words)),
        })),
        result: detail.result.map((part) => ({
            ...part,
            lines: part.lines.map((line) => sayLine(part.name, line, words)),
        })),
    };
}
