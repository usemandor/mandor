import type { FilePart, PartLine } from '../parts/file-part.js';
import { lineKey } from '../parts/line-key.js';
import { renderValue } from '../parts/render-value.js';
import type { Span } from './clash-spans.js';
import type { ClashUnit } from './clash-units.js';

/** The keys of the file that do not read under their own name. */
const PART_OF_KEY = new Map([['method', 'url']]);

function linesOf(parts: readonly FilePart[], name: string): PartLine[] {
    return parts.find((part) => part.name === name)?.lines ?? [];
}

function startsAt(lines: readonly PartLine[], at: number, row: readonly PartLine[]): boolean {
    return row.every((line, offset) => {
        const there = lines[at + offset];

        return there !== undefined && lineKey(there) === lineKey(line);
    });
}

/**
 * A row both sides have and that reads the same on both, as a secret with a value on each does:
 * it is shown by its name on the two of them.
 */
function rowSpan(unit: ClashUnit, mine: readonly FilePart[]): [string, Span] | undefined {
    const { shape, path, ours, theirs } = unit.conflict;
    const [name = '', row = ''] = path;

    if (shape !== 'row' || path.length !== 2 || ours === null || theirs === null) {
        return undefined;
    }

    const lines = linesOf(mine, name);
    const own = renderValue([ours.value], name);
    const starts = lines.flatMap((_line, at) => (startsAt(lines, at, own) ? [at] : []));
    const start = starts[Number(row.slice(row.lastIndexOf('#') + 1))] ?? starts[0];

    if (start === undefined) {
        return undefined;
    }

    const other = renderValue([theirs.value], name);

    return [name, { units: [unit.id], start, end: start + own.length, theirs: other }];
}

/** Puts a span where its lines are, joined to the one that already holds them. */
function placed(spans: readonly Span[], span: Span): Span[] {
    const over = spans.find((each) => span.start < each.end && each.start < span.end);

    if (over === undefined) {
        return [...spans, span].sort((one, other) => one.start - other.start);
    }

    return spans.map((each) =>
        each === over ? { ...each, units: [...each.units, ...span.units] } : each,
    );
}

/** A unit with no line to show sits at the end of its part: it still has to be answered. */
function atEnd(
    { id, conflict }: ClashUnit,
    names: readonly string[],
    mine: readonly FilePart[],
): [string, Span] {
    const key = conflict.path[0] ?? '';
    const wanted = PART_OF_KEY.get(key) ?? key;
    const name = names.includes(wanted) ? wanted : (names.at(-1) ?? wanted);
    const end = linesOf(mine, name).length;

    return [name, { units: [id], start: end, end, theirs: [] }];
}

/** Gives a place to every unit that changes no line a person reads. */
export function placeUnseen(
    units: readonly ClashUnit[],
    spans: Map<string, Span[]>,
    mine: readonly FilePart[],
): void {
    const seen = new Set([...spans.values()].flat().flatMap((span) => span.units));
    const names = [...spans.keys()];

    for (const unit of units.filter((each) => !seen.has(each.id))) {
        // One at the end of its part overlaps no other: it goes last.
        const [name, span] = rowSpan(unit, mine) ?? atEnd(unit, names, mine);

        spans.set(name, placed(spans.get(name) ?? [], span));
    }
}
