/** A box of a task, empty or ticked. */
const BOX = /\[(?:\s|x|X)\]/;

/** The ends of line of markdown, kept as parts of their own so that the text goes back as it was. */
const LINE_END = /(\r\n|\r|\n)/;

/**
 * The text with the box of the task whose item starts on this line, counted from 1, ticked if it
 * was not and unticked if it was. The line is the one the parser of the page read the item from,
 * so the page and the text cannot disagree on which task it is. The page is not where a doc
 * lives: ticking a box writes the text, and the text is what goes to disk.
 */
export function toggledTask(text: string, line: number): string {
    const parts = text.split(LINE_END);
    const before = 2 * (line - 1);

    if (before < 0 || before >= parts.length) {
        return text;
    }

    const start = parts.slice(0, before).join('').length;
    const rest = text
        .slice(start)
        .replace(BOX, (box) => (box === '[x]' || box === '[X]' ? '[ ]' : '[x]'));

    return text.slice(0, start) + rest;
}
