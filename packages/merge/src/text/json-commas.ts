import { jsonCodeOf } from './json-text.js';

/** How a line of JSON that ends a value ends: a text, a number, `true`, `false`, `null`, a close. */
const ENDS_A_VALUE = /["}\]0-9el]$/u;

/** How a line of JSON that starts an entry starts. */
const STARTS_A_VALUE = /^["{[\-0-9tfn]/u;

const CLOSES = /^[}\]]/u;

/** A line as written and as the parser reads it, column for column. */
type Line = { text: string; code: string };

function changed({ text, code }: Line, from: number, take: number, put: string): Line {
    const splice = (line: string) => `${line.slice(0, from)}${put}${line.slice(from + take)}`;

    return { text: splice(text), code: splice(code) };
}

/** The first of the two lines with the comma the second one asks of it, before any comment. */
function joined(before: Line, after: Line): Line {
    const end = before.code.trimEnd();
    const next = after.code.trimStart();

    if (end.endsWith(',') && CLOSES.test(next)) {
        return changed(before, end.length - 1, 1, '');
    }

    const asks = ENDS_A_VALUE.test(end) && STARTS_A_VALUE.test(next);

    return asks ? changed(before, end.length, 0, ',') : before;
}

/** Each line beside how the parser reads it, which takes the same room letter for letter. */
function readLines(lines: readonly string[]): Line[] {
    const code = jsonCodeOf(lines.join('\n'));
    let start = 0;

    return lines.map((text) => {
        const line = { text, code: code.slice(start, start + text.length) };

        start += text.length + 1;

        return line;
    });
}

/** The nearest line with something to read on it, going from `from` by `step`. */
function written(read: readonly Line[], from: number, step: number): Line | undefined {
    let at = from;

    while (read[at]?.code.trim() === '') {
        at += step;
    }

    return read[at];
}

/**
 * Sets the commas of JSON right where stretches of two texts were put one after another: each
 * seam is the index of the line that follows it. Only a trailing comma is added or taken.
 */
export function healSeams(lines: string[], seams: readonly number[]): void {
    if (seams.length === 0) {
        return;
    }

    const read = readLines(lines);

    for (const seam of seams) {
        const before = written(read, seam - 1, -1);
        const after = written(read, seam, 1);

        if (before !== undefined && after !== undefined) {
            Object.assign(before, joined(before, after));
        }
    }

    for (const [at, line] of read.entries()) {
        lines[at] = line.text;
    }
}
