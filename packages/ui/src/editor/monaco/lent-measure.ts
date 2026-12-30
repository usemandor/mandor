import { editor } from 'monaco-editor/editor/editor.api.js';

import type { LentRow } from '../lent-rows.js';
import type { RowSetting } from './lent-row-view.js';

/** The height the rows take: a line each, and more for one that wraps in the width there is. */
export function heightOf(
    shown: editor.ICodeEditor,
    rows: readonly LentRow[],
    setting: RowSetting,
): number {
    const columns = Math.floor(shown.getLayoutInfo().contentWidth / setting.column);
    const wraps = shown.getOption(editor.EditorOption.wordWrap) !== 'off';
    const lines = rows.reduce((total, row) => {
        const room = Math.max(1, columns - row.indent);
        const long = wraps && 'text' in row ? Math.ceil(row.text.length / room) : 1;

        return total + Math.max(1, long);
    }, 0);

    return lines * setting.lineHeight;
}

export function widthOf(rows: readonly LentRow[], setting: RowSetting): number {
    const longest = rows.reduce(
        (widest, row) => Math.max(widest, 'text' in row ? row.indent + row.text.length : 0),
        0,
    );

    return Math.ceil(longest * setting.column);
}

/** Where a row starts inside its block; by its place in the list while nothing is laid out. */
export function offsetOf(node: HTMLElement, at: number, lineHeight: number): number {
    const row = node.children[at];
    const laid = row instanceof HTMLElement ? row.offsetTop : 0;

    return laid > 0 ? laid : at * lineHeight;
}

export function paintedHeight(node: HTMLElement): number {
    return [...node.children].reduce(
        (total, row) => total + (row instanceof HTMLElement ? row.offsetHeight : 0),
        0,
    );
}
