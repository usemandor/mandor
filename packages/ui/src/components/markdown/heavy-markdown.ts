import { inlineCost } from './inline-cost.js';

/**
 * The most text drawn as markdown. Past it the parser and the tree take seconds, and a doc comes
 * down from an origin like any file: the window would stop each time it opens.
 */
const MAX_DRAWN_LENGTH = 256 * 1024;

/**
 * The longest run of indentation, quote marks and list markers a line may open with. Each level of
 * a list or a quote costs the parser a pass over what it holds, and a few thousand of them run out
 * of stack. No doc a person writes nests near this deep.
 */
const MAX_LEADING_RUN = 128;

const LEADING = /^[ \t>*+-]*/;

/**
 * The most the inline pass is asked to do: what one block of six thousand marks costs, about a
 * second. Past a few thousand more, emphasis nested that deep also runs out of stack.
 */
const MAX_INLINE_COST = 6_000 ** 2;

/**
 * Whether a text is too big, nests too deep or pairs too many marks to be drawn as markdown at once. Such a text is
 * shown as it is written, never parsed: what it says stays readable, and the window keeps
 * answering.
 */
export function isTooHeavyToDraw(text: string): boolean {
    if (text.length > MAX_DRAWN_LENGTH) {
        return true;
    }

    if (text.split('\n').some((line) => (LEADING.exec(line)?.[0].length ?? 0) > MAX_LEADING_RUN)) {
        return true;
    }

    return inlineCost(text) > MAX_INLINE_COST;
}
