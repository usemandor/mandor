import { insertPlainText, rangeOfOffsets } from '@mandor/ui';

/**
 * Writes a suggested name over all the field held, with the caret after it. It goes through the
 * browser, so Ctrl+Z gives back what was typed. Answers whether the browser made the edit, which
 * the field then hears as typing; otherwise the caller hands the name on.
 */
export function completeName(node: HTMLElement, name: string): boolean {
    const selection = document.getSelection();

    selection?.removeAllRanges();
    selection?.addRange(rangeOfOffsets(node, 0, node.textContent.length));

    return insertPlainText(node, name);
}
