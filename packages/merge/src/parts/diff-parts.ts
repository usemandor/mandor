import type { FilePart, PartLine } from './file-part.js';
import { type Change, lineDiff } from './line-diff.js';
import { lineKey } from './line-key.js';
import { markOf, type Mark } from './mark-of.js';

/** One line of a comparison, with its number on each side that has it. */
export type DiffRow = {
    kind: 'same' | 'removed' | 'added';
    line: PartLine;
    before?: number;
    after?: number;
    mark?: Mark;
};

export type DiffPart = { name: string; rows: DiffRow[] };

/** The number the next line of each side takes: a file is numbered across its parts. */
type Numbers = { before: number; after: number };

/** The names of both, those of `after` in their order and the gone ones beside their neighbour. */
function namesOf(before: readonly FilePart[], after: readonly FilePart[]): string[] {
    const names = after.map((part) => part.name);
    let next = 0;

    for (const { name } of before) {
        const found = names.indexOf(name);

        if (found === -1) {
            names.splice(next, 0, name);
        }

        next = names.indexOf(name) + 1;
    }

    return names;
}

/** Gives the lines of a run that was rewritten one for one the span that differs. */
function marked(removed: DiffRow[], added: DiffRow[]): DiffRow[] {
    for (const [at, pair] of added.entries()) {
        const row = removed[at];

        if (row === undefined || removed.length !== added.length) {
            break;
        }

        const marks = markOf(row.line.text, pair.line.text);

        if (marks !== undefined) {
            [row.mark, pair.mark] = marks;
        }
    }

    return [...removed, ...added];
}

function rowsOfChange(
    change: Change,
    lines: { before: PartLine[]; after: PartLine[] },
    numbers: Numbers,
): DiffRow[] {
    const removed = lines.before
        .slice(change.before[0], change.before[0] + change.before[1])
        .map((line): DiffRow => ({ kind: 'removed', line, before: numbers.before++ }));
    const added = lines.after
        .slice(change.after[0], change.after[0] + change.after[1])
        .map((line): DiffRow => ({ kind: 'added', line, after: numbers.after++ }));

    return marked(removed, added);
}

function rowsOf(before: PartLine[], after: PartLine[], numbers: Numbers): DiffRow[] {
    const changes = lineDiff(before.map(lineKey), after.map(lineKey));
    const rows: DiffRow[] = [];
    let at = 0;

    function keep(upTo: number): void {
        for (const line of after.slice(at, upTo)) {
            rows.push({ kind: 'same', line, before: numbers.before++, after: numbers.after++ });
        }
    }

    for (const change of changes) {
        keep(change.after[0]);
        rows.push(...rowsOfChange(change, { before, after }, numbers));
        at = change.after[0] + change.after[1];
    }

    keep(after.length);

    return rows;
}

function linesOf(parts: readonly FilePart[], name: string): PartLine[] {
    return parts.find((part) => part.name === name)?.lines ?? [];
}

/** Two versions of a file, part by part and line by line. */
export function diffParts(before: readonly FilePart[], after: readonly FilePart[]): DiffPart[] {
    const numbers = { before: 1, after: 1 };

    return namesOf(before, after).map((name) => ({
        name,
        rows: rowsOf(linesOf(before, name), linesOf(after, name), numbers),
    }));
}
