import type { editor } from 'monaco-editor/editor/editor.api.js';
import type { TextRange } from '@mandor/validate';

/** Selects `[from, to)` of the model, in the middle of the view when it was out of it. */
export function selectRange(
    shown: editor.IStandaloneCodeEditor,
    model: editor.ITextModel,
    range: TextRange,
): void {
    const start = model.getPositionAt(range.from);
    const end = model.getPositionAt(range.to);
    const selection = {
        endColumn: end.column,
        endLineNumber: end.lineNumber,
        startColumn: start.column,
        startLineNumber: start.lineNumber,
    };

    shown.setSelection(selection);
    shown.revealRangeInCenterIfOutsideViewport(selection);
    shown.focus();
}
