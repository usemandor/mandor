import { format, type Edit, type FormattingOptions } from 'jsonc-parser';

import { maskedTemplates } from '../template-mask/template-mask.js';

/** What one level of the layout steps in by. */
export type JsonIndent = { size: number; withTabs: boolean };

/**
 * The edits of a layout applied in one pass. A layout is one edit per gap between tokens, and
 * `applyEdits` of the library rebuilds the whole text for each: a megabyte took minutes of a
 * frozen window. The edits of a layout never overlap, so the text is cut once, in order.
 */
function appliedEdits(text: string, edits: readonly Edit[]): string {
    const pieces: string[] = [];
    let at = 0;

    for (const edit of edits.toSorted((one, other) => one.offset - other.offset)) {
        pieces.push(text.slice(at, edit.offset), edit.content);
        at = edit.offset + edit.length;
    }

    pieces.push(text.slice(at));

    return pieces.join('');
}

/**
 * A JSON text laid out, with its comments and templates where they were written: the layout only
 * moves the whitespace between tokens. Templates are masked to be read, and since a mask keeps
 * every offset, the edits computed on it land on the real text untouched. It reads the text as it
 * comes: whoever calls says first whether it parses and is not nested too deep.
 */
export function laidOutJson(text: string, { size, withTabs }: JsonIndent): string {
    const options: FormattingOptions = { eol: '\n', insertSpaces: !withTabs, tabSize: size };

    return appliedEdits(text, format(maskedTemplates(text), undefined, options));
}
