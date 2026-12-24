/** What a line holds on both sides of the text a paste would replace. */
export type PasteAround = { head: string; tail: string };

/**
 * The line split where a paste would land: around the selection it has, or at its end when the
 * caret is elsewhere, the same place `insertPlainText` writes. An owner that takes a paste needs
 * it to make the line the paste would have left.
 */
export function textAroundSelection(line: HTMLElement): PasteAround {
    const selection = window.getSelection();
    const range = selection?.rangeCount === 0 ? undefined : selection?.getRangeAt(0);
    const text = line.textContent;

    if (range === undefined || !line.contains(range.commonAncestorContainer)) {
        return { head: text, tail: '' };
    }

    const before = document.createRange();

    before.selectNodeContents(line);
    before.setEnd(range.startContainer, range.startOffset);

    const head = before.toString();

    return { head, tail: text.slice(head.length + range.toString().length) };
}
