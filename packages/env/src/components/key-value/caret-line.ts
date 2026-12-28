import { caretOffsetIn, caretRectAt } from '@mandor/ui';

/**
 * Whether the text goes on past the line the caret is on, up or down: in a cell open over several
 * lines the arrow walks them before it leaves for the row beside.
 */
export function hasLineBeyond(line: HTMLElement, step: number): boolean {
    const at = caretOffsetIn(line);
    const caret = at === null ? null : caretRectAt(line, at);

    // An empty line, or a platform that measures nothing, has no line to go to.
    if (caret === null || caret.height === 0) {
        return false;
    }

    const above = caret.top - line.getBoundingClientRect().top + line.scrollTop;
    const below = line.scrollHeight - above - caret.height;

    return (step < 0 ? above : below) > caret.height / 2;
}
