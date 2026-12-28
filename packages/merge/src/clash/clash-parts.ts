import type { FileInput } from '../file/merge-file.js';
import type { FilePart, PartLine } from '../parts/file-part.js';
import { type Change, lineDiff } from '../parts/line-diff.js';
import { lineKey } from '../parts/line-key.js';
import { markOf } from '../parts/mark-of.js';
import { readParts } from '../parts/read-parts.js';
import type { ClashLine, ClashPart, ClashRow } from './clash-reading.js';
import { type Continues, joinedSpans, spanOf, type Span } from './clash-spans.js';
import type { ClashUnit } from './clash-units.js';
import { placeUnseen } from './unseen-units.js';
import type { Near } from './near-rows.js';
import type { Versions } from './versions.js';

/** The file read with theirs kept in the units named, and ours in the rest. */
type Read = (theirs: readonly string[]) => FilePart[];

/** The parts that are lists of rows, where an indented line says more of the row above it. */
const ROW_PARTS = new Set(['headers', 'query', 'pathParams', 'params', 'variables']);

function isIndented(line: PartLine | undefined): boolean {
    return line?.text.startsWith('  ') === true;
}

function continuationIn(name: string): Continues | undefined {
    return ROW_PARTS.has(name) ? isIndented : undefined;
}

function linesOf(parts: readonly FilePart[], name: string): PartLine[] {
    return parts.find((part) => part.name === name)?.lines ?? [];
}

/** The numbers of the lines that are not what the file said before either side touched it. */
function newLines(base: readonly PartLine[], lines: readonly PartLine[]): Set<number> {
    return new Set(
        lineDiff(base.map(lineKey), lines.map(lineKey)).flatMap(({ after: [start, length] }) =>
            Array.from({ length }, (_, at) => start + at),
        ),
    );
}

/** The lines of two stretches, each beside the one at its place in the other. */
function paired(
    ours: readonly ClashLine[],
    theirs: readonly ClashLine[],
): [ClashLine, ClashLine][] {
    return ours.flatMap((line, at) =>
        theirs.slice(at, at + 1).map((other): [ClashLine, ClashLine] => [line, other]),
    );
}

/** One stretch that differs: line against line when they pair up, whole lines when they do not. */
function markChange(sides: { ours: ClashLine[]; theirs: ClashLine[] }, change: Change): void {
    const ours = sides.ours.slice(change.before[0], change.before[0] + change.before[1]);
    const theirs = sides.theirs.slice(change.after[0], change.after[0] + change.after[1]);

    if (ours.length !== theirs.length) {
        const shared = sides.ours.length > ours.length;

        for (const line of shared ? [...ours, ...theirs] : []) {
            line.mark = [0, line.text.length];
        }

        return;
    }

    for (const [line, other] of paired(ours, theirs)) {
        const marks = markOf(line.text, other.text);

        if (marks !== undefined) {
            [line.mark, other.mark] = marks;
        }
    }
}

/** The two sides of a span, with what sets them apart. */
function sidesOf(ours: PartLine[], theirs: PartLine[]): { ours: ClashLine[]; theirs: ClashLine[] } {
    const sides = {
        ours: ours.map((line): ClashLine => ({ ...line })),
        theirs: theirs.map((line): ClashLine => ({ ...line })),
    };

    for (const change of lineDiff(ours.map(lineKey), theirs.map(lineKey))) {
        markChange(sides, change);
    }

    return sides;
}

function clashRow(span: Span, lines: PartLine[], both: ReadonlySet<string>): ClashRow {
    return {
        units: span.units,
        ...sidesOf(lines.slice(span.start, span.end), span.theirs),
        canBoth: span.units.every((unit) => both.has(unit)),
    };
}

/** The lines of a part with each span standing where its lines were. */
function rowsOf(
    lines: PartLine[],
    spans: readonly Span[],
    base: readonly PartLine[],
    both: ReadonlySet<string>,
): ClashRow[] {
    const merged = newLines(base, lines);
    const rows: ClashRow[] = [];
    let at = 0;

    function keep(upTo: number): void {
        for (const [offset, line] of lines.slice(at, upTo).entries()) {
            rows.push(merged.has(at + offset) ? { line, merged: true } : { line });
        }

        at = upTo;
    }

    for (const span of spans) {
        keep(span.start);
        rows.push(clashRow(span, lines, both));
        at = span.end;
    }

    keep(lines.length);

    return rows;
}

function keepSpan(found: Map<string, Span[]>, name: string, span: Span | undefined): void {
    const spans = found.get(name) ?? [];

    found.set(name, spans);
    spans.push(...(span === undefined ? [] : [span]));
}

/** Adds what one unit alone changes, part by part: the parts its version brings are new ones. */
function addSpans(
    found: Map<string, Span[]>,
    id: string,
    mine: readonly FilePart[],
    version: readonly FilePart[],
): void {
    const names = new Set([...found.keys(), ...version.map((part) => part.name)]);

    for (const name of names) {
        const lines = linesOf(version, name);

        keepSpan(found, name, spanOf([id], linesOf(mine, name), lines, continuationIn(name)));
    }
}

/**
 * Adds what one unit changes reading only the rows around it. A stretch that reaches a cut end may
 * go on past it, so more rows are read. `false` for a unit that sits in no row.
 */
function addNear(found: Map<string, Span[]>, id: string, near: Near, reach = 1): boolean {
    const stretch = near(id, reach);

    if (stretch === undefined) {
        return false;
    }

    const { name, at, more, ours, theirs } = stretch;
    const span = spanOf([id], ours, theirs, continuationIn(name));

    if (
        span !== undefined &&
        ((at > 0 && span.start === 0) || (more && span.end === ours.length))
    ) {
        return addNear(found, id, near, reach * 2);
    }

    keepSpan(found, name, span && { ...span, start: at + span.start, end: at + span.end });

    return true;
}

/** Where each unit shows. One version is read at a time and none is kept: a long file has many. */
function unitSpans(
    units: readonly ClashUnit[],
    mine: readonly FilePart[],
    read: Read,
    near: Near,
): Map<string, Span[]> {
    const found = new Map(mine.map((part): [string, Span[]] => [part.name, []]));

    for (const { id } of units) {
        if (!addNear(found, id, near)) {
            addSpans(found, id, mine, read([id]));
        }
    }

    return found;
}

/**
 * The file part by part with every unit where it shows: each one is found by comparing the file
 * with theirs kept in that unit alone against the file with ours everywhere.
 */
export function clashParts(
    input: FileInput,
    units: readonly ClashUnit[],
    versions: Versions,
): ClashPart[] {
    const read: Read = (theirs) =>
        versions.read(Object.fromEntries(theirs.map((id) => [id, 'theirs' as const])));

    const mine = read([]);
    const found = unitSpans(units, mine, read, versions.near);
    const spans = new Map(
        [...found].map(([name, each]) => {
            const lines = linesOf(mine, name);
            const continues = continuationIn(name);
            const spanIn = (ids: string[]): Span | undefined =>
                spanOf(ids, lines, linesOf(read(ids), name), continues);

            return [name, joinedSpans(each, spanIn)];
        }),
    );
    const base = readParts(input.path, input.base);
    const both = new Set(units.filter((unit) => unit.both).map((unit) => unit.id));

    placeUnseen(units, spans, mine);

    return [...spans].map(([name, held]) => ({
        name,
        rows: rowsOf(linesOf(mine, name), held, linesOf(base, name), both),
    }));
}
