import { isEscaped } from '@mandor/schema';
import { insertPlainText, rangeOfOffsets } from '@mandor/ui';

const OPENING = /\{\{/g;
/** The rest of a name already closed: what a name may hold, as `openVariable` tells it. */
const CLOSING_TAIL = /^[^{}\n]*\}\}/;

/**
 * Closes the variable being written at the tail of the field with the name picked: the open
 * braces and everything after them are replaced by the closed token, and the caret is left
 * right after it. The edit happens in the DOM, so it composes with the caret the field
 * already holds instead of repainting it from outside. `end` cuts the question at the caret,
 * for fields that drew the closing braces in advance. Answers whether the browser made the
 * edit, which the field then hears as typing; otherwise the caller hands the text on.
 */
export function completeVariable(node: HTMLElement, name: string, end?: number): boolean {
    const text = node.textContent;
    let stop = end ?? text.length;

    // With the caret inside a written variable, the rest of its name and its close belong to the
    // token being completed: absorb them, or completing would leave them behind the new one.
    stop += CLOSING_TAIL.exec(text.slice(stop))?.[0].length ?? 0;

    let start = -1;

    for (const match of text.matchAll(OPENING)) {
        if (match.index + 2 <= stop && !isEscaped(text, match.index)) {
            start = match.index;
        }
    }

    if (start === -1) {
        return false;
    }

    const selection = document.getSelection();

    selection?.removeAllRanges();
    selection?.addRange(rangeOfOffsets(node, start, stop));

    return insertPlainText(node, `{{${name}}}`);
}
