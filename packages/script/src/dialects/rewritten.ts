import MagicString from 'magic-string';

import type { ScriptEdit, ScriptRange } from './dialect.js';

/** A script, or the stretch `range` of it, with `edits` written in: none of them over another. */
export function rewritten(
    source: string,
    edits: readonly ScriptEdit[],
    range?: ScriptRange,
): string {
    const text = new MagicString(source);

    edits.forEach(({ from, text: replacement, to }) => {
        // Nothing to write over: it goes in ahead of what follows, and no overwrite takes it away.
        if (from === to) {
            text.prependRight(from, replacement);

            return;
        }

        text.overwrite(from, to, replacement);
    });

    // A stretch stops short of what is inserted past its end, which the whole script keeps.
    return range === undefined ? text.toString() : text.slice(range.from, range.to);
}
