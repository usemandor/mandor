import type { EditorReference } from './editor-reference.js';
import { lentLines } from './lent-block.js';
import { lentPlaces, lineStarts, type LentPlace } from './lent-places.js';

/** The arrow of one row: what it opens, and whether it is open. */
export type LentToggle = { key: string; name: string; open: boolean };

/** One line painted under a written one. Columns are counted from the margin of the text. */
export type LentRow = {
    indent: number;
    /** Where a thin line runs down the row: one per lent text it stands in. */
    guides: readonly number[];
} & (
    | {
          kind: 'code';
          text: string;
          /** The names of the line, at offsets of `text`. */
          links: readonly EditorReference[];
          toggle: LentToggle | null;
          /** Lent text is toned down; what the document itself says of its call is not. */
          lent: boolean;
      }
    | { kind: 'more'; key: string; count: number }
    | { kind: 'blank' }
);

/** What the rows ask of whoever paints them. */
export type LentContext = {
    textOf: (name: string) => string | undefined;
    callsOf: (text: string) => readonly EditorReference[];
    isOpen: (key: string, whole: boolean) => boolean;
    /** Whether a long text was asked for whole. */
    showsAll: (key: string) => boolean;
    tabSize: number;
};

/** A lent text longer than this shows its first lines and says how many more there are. */
const LONG = 14;
const SHOWN = 12;

type Frame = { indent: number; guides: readonly number[] };

/** The names written between two offsets of a text, counted from the first. */
function linksWithin(
    calls: readonly EditorReference[],
    from: number,
    to: number,
): EditorReference[] {
    return calls
        .filter((call) => call.from >= from && call.to <= to)
        .map((call) => ({ ...call, from: call.from - from, to: call.to - from }));
}

type Block = {
    /** The key the block was opened under, which the keys inside it start with. */
    key: string;
    lines: readonly string[];
    starts: readonly number[];
    calls: readonly EditorReference[];
    places: readonly LentPlace[];
    frame: Frame;
};

/** The lines of a lent text, read as a document of their own: its names and its calls. */
function blockOf(key: string, lines: readonly string[], frame: Frame, context: LentContext): Block {
    // The braces the lines were written between: without them they are no JSON to read.
    const text = ['{', ...lines, '}'].join('\n');
    const calls = context.callsOf(text);
    const callable = calls.filter((call) => call.warning === undefined);
    const places = lentPlaces(text, callable, context.tabSize).map((place) => ({
        ...place,
        key: `${key}>${place.key}`,
    }));

    return { key, lines, starts: lineStarts(text), calls, places, frame };
}

type Line = { at: number; text: string; place: LentPlace | undefined };

function codeRow(
    block: Block,
    { at, text }: Line,
    stretch: { from: number; to: number; indent: number; text: string },
    toggle: LentToggle | null,
): LentRow {
    const start = (block.starts[at + 1] ?? 0) + stretch.from;

    return {
        kind: 'code',
        indent: block.frame.indent + stretch.indent,
        guides: block.frame.guides,
        text: stretch.text,
        links: linksWithin(block.calls, start, start + Math.min(stretch.to, text.length)),
        toggle,
        lent: true,
    };
}

/** A line as it is written, with the arrow of the call it opens. */
function plainRow(block: Block, line: Line, toggle: LentToggle | null): LentRow {
    const trimmed = line.text.trimStart();
    const indent = line.text.length - trimmed.length;

    return codeRow(
        block,
        line,
        { from: indent, to: line.text.length, indent, text: trimmed },
        toggle,
    );
}

/** An open call of a line split in three: what opens it, what it says, its text and what closes. */
function splitRows(block: Block, line: Line, place: LentPlace, context: LentContext): LentRow[] {
    const { split } = place;
    const toggle = { key: place.key, name: place.name, open: true };

    if (split === null) {
        return [];
    }

    const trimmed = line.text.trimStart();
    const indent = line.text.length - trimmed.length;
    const head =
        split.body === null
            ? [plainRow(block, { ...line, text: line.text.slice(0, split.cut) }, toggle)]
            : [
                  codeRow(
                      block,
                      line,
                      {
                          from: indent,
                          to: split.cut,
                          indent,
                          text: line.text.slice(indent, split.cut),
                      },
                      toggle,
                  ),
                  codeRow(
                      block,
                      line,
                      {
                          from: split.bodyAt,
                          to: line.text.length,
                          indent: place.indent,
                          text: split.body,
                      },
                      null,
                  ),
              ];
    const closing =
        split.closing === null
            ? []
            : [
                  codeRow(
                      block,
                      line,
                      {
                          from: line.text.length - split.closing.length,
                          to: line.text.length,
                          indent: place.outdent,
                          text: split.closing,
                      },
                      null,
                  ),
              ];

    return [...head, ...lentUnder(block, place, context), ...closing];
}

/** The text a call lends, under it and one line further in. */
function lentUnder(block: Block, place: LentPlace, context: LentContext): LentRow[] {
    const indent = block.frame.indent + place.indent;

    return lentRows(place, { indent, guides: [...block.frame.guides, indent] }, context);
}

function lineRows(block: Block, at: number, context: LentContext): LentRow[] {
    // The first line of the block is the brace it was wrapped in.
    const here = block.places.filter(
        (place) => place.arrowLine === at + 2 || place.line === at + 2,
    );
    const place = here.find((each) => each.line === at + 2);
    const opens = block.places.find((each) => each.arrowLine === at + 2);
    const line = { at, text: block.lines[at] ?? '', place };
    const arrowed = opens ?? (place !== undefined && place.arrowLine < 2 ? place : undefined);
    const toggle =
        arrowed === undefined
            ? null
            : {
                  key: arrowed.key,
                  name: arrowed.name,
                  open: context.isOpen(arrowed.key, false),
              };

    if (place === undefined || !context.isOpen(place.key, false)) {
        return [plainRow(block, line, toggle)];
    }

    if (place.split !== null) {
        return splitRows(block, line, place, context);
    }

    return [plainRow(block, line, toggle), ...lentUnder(block, place, context)];
}

/** The rows a call lends: the text kept under its name, with what is open inside it. */
export function lentRows(place: LentPlace, frame: Frame, context: LentContext): LentRow[] {
    const text = context.textOf(place.name);

    if (text === undefined) {
        return [];
    }

    const lines = lentLines(text, context.tabSize);
    const block = blockOf(place.key, lines, frame, context);
    const shown = lines.length > LONG && !context.showsAll(place.key) ? SHOWN : lines.length;
    const rows = Array.from({ length: shown }, (_, at) => lineRows(block, at, context)).flat();

    if (shown === lines.length) {
        return rows;
    }

    return [...rows, { kind: 'more', key: place.key, count: lines.length - shown, ...frame }];
}

/** What a written line said of its call, painted where the line would have gone on. */
function ownRow(text: string, indent: number, links: readonly EditorReference[]): LentRow {
    return { kind: 'code', indent, guides: [], text, links, toggle: null, lent: false };
}

/**
 * The rows under a written call that is open. Where a brace shares the line, the lines it would
 * have had are painted around the lent text, and left blank while the line shows as written, so
 * nothing below ever moves.
 */
export function zoneRows(
    place: LentPlace,
    lineStart: number,
    written: boolean,
    context: LentContext,
): LentRow[] {
    const { indent, outdent, split, call } = place;
    const lent = lentRows(place, { indent, guides: [indent] }, context);
    const blank: LentRow = { kind: 'blank', indent: 0, guides: [] };

    if (split === null) {
        return lent;
    }

    const at = lineStart + split.bodyAt;
    const links = linksWithin([call], at, at + (split.body?.length ?? 0));
    const body = split.body === null ? [] : [written ? blank : ownRow(split.body, indent, links)];
    const closing =
        split.closing === null ? [] : [written ? blank : ownRow(split.closing, outdent, [])];

    return [...body, ...lent, ...closing];
}
