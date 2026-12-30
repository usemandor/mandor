import type { editor } from 'monaco-editor/editor/editor.api.js';

import type { LentPlace } from '../lent-places.js';
import type { FindWatch } from './lent-find.js';

/** Whether a line takes more than one row of the view, where hiding its end would leave a gap. */
function wraps(shown: editor.ICodeEditor, model: editor.ITextModel, line: number): boolean {
    const end = model.getLineMaxColumn(line);

    return shown.getTopForPosition(line, end) > shown.getTopForLineNumber(line);
}

function touched(shown: editor.ICodeEditor, line: number): boolean {
    const selections = shown.hasTextFocus() ? (shown.getSelections() ?? []) : [];

    return selections.some(
        (selection) => selection.startLineNumber <= line && line <= selection.endLineNumber,
    );
}

/** The split lines that show as they are written: the caret is on them, or find is looking. */
export function writtenOf(
    shown: editor.ICodeEditor,
    places: readonly LentPlace[],
    find: FindWatch,
): Set<LentPlace> {
    const model = shown.getModel();
    const split = places.filter((place) => place.split !== null);

    return new Set(
        split.filter(
            (place) =>
                model !== null &&
                (find.open() || wraps(shown, model, place.line) || touched(shown, place.line)),
        ),
    );
}
