import { Range, type editor } from 'monaco-editor/editor/editor.api.js';

import type { EditorLent } from '../editor-lent.js';
import { lineStarts, type LentPlace } from '../lent-places.js';
import { zoneRows, type LentContext, type LentRow, type LentToggle } from '../lent-rows.js';
import type { LentArrow } from './lent-arrows.js';
import type { LentZoneAsk, LentZones } from './lent-zones.js';

/** Between the keys of one arrow: a key is written with names of the document, spaces and all. */
export const BETWEEN_KEYS = '\n';

/** What was opened and closed in one document, and what was asked for whole. */
export type LentState = { open: Map<string, boolean>; all: Set<string> };

export function newLentState(): LentState {
    return { open: new Map(), all: new Set() };
}

export function lentContext(lent: EditorLent, state: LentState, tabSize: number): LentContext {
    return {
        textOf: lent.textOf,
        callsOf: lent.callsOf,
        isOpen: (key, whole) => state.open.get(key) ?? whole,
        showsAll: (key) => state.all.has(key),
        tabSize,
    };
}

/** The rows under each open call, in the order the lines are written. */
export function zoneAsks(
    text: string,
    places: readonly LentPlace[],
    written: ReadonlySet<LentPlace>,
    context: LentContext,
): LentZoneAsk[] {
    const starts = lineStarts(text);

    return places
        .filter((place) => context.isOpen(place.key, place.whole))
        .map((place) => ({
            key: place.key,
            after: place.line,
            order: place.call.from,
            rows: zoneRows(place, starts[place.line - 1] ?? 0, written.has(place), context),
        }));
}

/** The rest of a split line is kept where it is and not seen, so the caret never moves. */
function cutOf(model: editor.ITextModel, place: LentPlace): editor.IModelDeltaDecoration[] {
    if (place.split === null) {
        return [];
    }

    const { line } = place;
    const range = new Range(line, place.split.cut + 1, line, model.getLineMaxColumn(line));

    return [{ options: { inlineClassName: 'mandor-lent-cut' }, range }];
}

/** The folding arrow of the editor gives way to the one of the call. */
function arrowedOf(place: LentPlace): editor.IModelDeltaDecoration {
    return {
        options: { linesDecorationsClassName: 'mandor-lent-arrowed' },
        range: new Range(place.arrowLine, 1, place.arrowLine, 1),
    };
}

export function lentDecorations(
    model: editor.ITextModel,
    places: readonly LentPlace[],
    written: ReadonlySet<LentPlace>,
    context: LentContext,
): editor.IModelDeltaDecoration[] {
    const hidden = places.filter(
        (place) => context.isOpen(place.key, place.whole) && !written.has(place),
    );

    return [...hidden.flatMap((place) => cutOf(model, place)), ...places.map(arrowedOf)];
}

function inView(shown: editor.ICodeEditor, line: number): number | null {
    const seen = shown
        .getVisibleRanges()
        .some((range) => range.startLineNumber <= line && line <= range.endLineNumber);

    return seen ? shown.getTopForLineNumber(line) - shown.getScrollTop() : null;
}

/** One arrow per line that opens calls: it opens them all, or closes them all. */
function writtenArrows(
    shown: editor.ICodeEditor,
    places: readonly LentPlace[],
    context: LentContext,
): LentArrow[] {
    const lines = new Map<number, LentPlace[]>();

    places.forEach((place) => {
        lines.set(place.arrowLine, [...(lines.get(place.arrowLine) ?? []), place]);
    });

    return [...lines].map(([line, here]) => ({
        key: here.map((place) => place.key).join(BETWEEN_KEYS),
        name: here.map((place) => place.name).join(', '),
        open: here.every((place) => context.isOpen(place.key, place.whole)),
        top: () => inView(shown, line),
    }));
}

function togglesOf(rows: readonly LentRow[]): LentToggle[] {
    return rows.flatMap((row) => ('toggle' in row && row.toggle !== null ? [row.toggle] : []));
}

/** What the arrows are told from, once the blocks are up. */
type Drawn = {
    asks: readonly LentZoneAsk[];
    context: LentContext;
    places: readonly LentPlace[];
    zones: LentZones;
};

/** The arrows of the written lines and of the lent ones. */
export function lentArrowsOf(
    shown: editor.ICodeEditor,
    { asks, context, places, zones }: Drawn,
): LentArrow[] {
    const lent = asks.flatMap((ask) =>
        togglesOf(ask.rows).map((toggle) => ({ ...toggle, top: () => zones.rowTop(toggle.key) })),
    );

    return [...writtenArrows(shown, places, context), ...lent];
}
