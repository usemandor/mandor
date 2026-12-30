import { findNodeAtOffset, getNodePath, parseTree, type Node } from 'jsonc-parser';

import type { EditorReference } from './editor-reference.js';

/** A line written with the braces of an object that calls, to be painted as if it were three. */
type LentSplit = {
    /** The column, counted from 0, from which the written line is not seen. */
    cut: number;
    /** What the line said between the braces, painted under it; `null` when it stays seen. */
    body: string | null;
    /** The column of the written line the body starts at. */
    bodyAt: number;
    /** What closes the object, painted after the lent text; `null` when it has a line of its own. */
    closing: string | null;
};

/** One object of a document that calls a text kept elsewhere. Lines are counted from 1. */
export type LentPlace = {
    /** Where the object stands, so what was opened is found again after the text changes. */
    key: string;
    name: string;
    /** The line the object opens on, which is where its arrow is. */
    arrowLine: number;
    /** The line the call is written on: the lent text goes under it. */
    line: number;
    /** The column the lent text starts at, and the one the object's own line is indented to. */
    indent: number;
    outdent: number;
    split: LentSplit | null;
    /** The whole document is this call and nothing else. */
    whole: boolean;
    call: EditorReference;
};

/** The offset each line of a text starts at. */
export function lineStarts(text: string): number[] {
    const starts = [0];

    for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) {
        starts.push(at + 1);
    }

    return starts;
}

/** The line, counted from 0, an offset stands in. */
export function lineAt(starts: readonly number[], offset: number): number {
    let low = 0;
    let high = starts.length - 1;

    while (low < high) {
        const middle = Math.ceil((low + high) / 2);

        if ((starts[middle] ?? 0) <= offset) {
            low = middle;
        } else {
            high = middle - 1;
        }
    }

    return low;
}

/** How many columns a stretch takes, a tab reaching the next stop. */
export function columnsOf(stretch: string, tabSize: number): number {
    const [head = '', ...rest] = stretch.split('\t');

    return rest.reduce(
        (columns, part) => columns - (columns % tabSize) + tabSize + part.length,
        head.length,
    );
}

/**
 * The step a text is indented by, read from the text itself, which need not be the one the editor
 * writes with; the editor's for a text nothing is indented in.
 */
export function indentUnit(text: string, tabSize: number): number {
    const steps = text.split('\n').flatMap((line) => {
        const lead = /^[ \t]*(?=\S)/u.exec(line)?.[0] ?? '';

        return lead === '' ? [] : [columnsOf(lead, tabSize)];
    });

    return steps.length === 0 ? tabSize : Math.min(...steps);
}

type Lines = { text: string; starts: readonly number[]; tabSize: number; unit: number };

function lineText({ text, starts }: Lines, line: number): string {
    const from = starts[line] ?? 0;
    const next = starts[line + 1];

    return text.slice(from, next === undefined ? text.length : next - 1);
}

function indentOf(lines: Lines, line: number): number {
    const written = lineText(lines, line);

    return columnsOf(written.slice(0, written.length - written.trimStart().length), lines.tabSize);
}

/** The object a call is a member of, when the call is a `$ref` of one. */
function callerOf(root: Node, call: EditorReference): { object: Node; key: Node } | undefined {
    const value = findNodeAtOffset(root, call.from + 1);
    const property = value?.parent;
    const key = property?.children?.[0];
    const object = property?.parent;

    if (key?.value !== '$ref' || value === key || object?.type !== 'object') {
        return undefined;
    }

    return { object, key };
}

type Braces = { open: number; close: number; valueEnd: number };

/**
 * How the line of the call is split, when a brace shares it: the object written whole on one line,
 * its opening beside the call, or its closing right after it.
 */
function splitOf(lines: Lines, line: number, braces: Braces): LentSplit | null {
    const from = lines.starts[line] ?? 0;
    const written = lineText(lines, line);
    const opens = braces.open >= from;
    const closes = braces.close < from + written.length;
    const after = written.slice(braces.valueEnd - from);

    if (opens && (closes || /^\s*,?\s*$/u.test(after))) {
        const cut = braces.open - from + 1;
        const end = closes ? braces.close - from : written.length;
        const closing = closes ? written.slice(end) : null;
        const said = written.slice(cut, end);
        const bodyAt = cut + said.length - said.trimStart().length;

        return { cut, body: said.trim(), bodyAt, closing };
    }

    if (!opens && closes && lines.text.slice(braces.valueEnd, braces.close).trim() === '') {
        const cut = braces.close - from;

        return { cut, body: null, bodyAt: cut, closing: written.slice(cut) };
    }

    return null;
}

function placeOf(lines: Lines, root: Node, call: EditorReference): LentPlace | undefined {
    const caller = callerOf(root, call);

    if (caller === undefined) {
        return undefined;
    }

    const { object, key } = caller;
    const line = lineAt(lines.starts, call.from);
    const open = lineAt(lines.starts, object.offset);
    const split = splitOf(lines, line, {
        open: object.offset,
        close: object.offset + object.length - 1,
        valueEnd: call.to,
    });
    const outdent = indentOf(lines, open);
    const keyStart = lines.starts[lineAt(lines.starts, key.offset)] ?? 0;
    const keyColumn = columnsOf(lines.text.slice(keyStart, key.offset), lines.tabSize);

    return {
        key: `${getNodePath(object).join('/')}:${call.name}`,
        name: call.name,
        arrowLine: open + 1,
        line: line + 1,
        indent: split !== null && split.body !== null ? outdent + lines.unit : keyColumn,
        outdent,
        split,
        whole: object === root && object.children?.length === 1,
        call,
    };
}

/** A line split twice over cannot be painted as both: two calls on one line leave it as written. */
function unshared(places: readonly LentPlace[]): LentPlace[] {
    return places.map((place) =>
        places.some((other) => other !== place && other.line === place.line)
            ? { ...place, split: null }
            : place,
    );
}

/** The objects of a text that call something there is a text for, in the order written. */
export function lentPlaces(
    text: string,
    calls: readonly EditorReference[],
    tabSize: number,
): LentPlace[] {
    const root = calls.length === 0 ? undefined : parseTree(text, [], { allowTrailingComma: true });

    if (root === undefined) {
        return [];
    }

    const starts = lineStarts(text);
    const lines = { text, starts, tabSize, unit: indentUnit(text, tabSize) };

    return unshared(
        calls.flatMap((call) => {
            const place = placeOf(lines, root, call);

            return place === undefined ? [] : [place];
        }),
    );
}
