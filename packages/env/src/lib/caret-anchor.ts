import { caretRectAt } from '@mandor/ui';

/** Where a list hangs from: the spot of the line where the writing left the caret. */
export function caretAnchorOf(node: HTMLSpanElement | null, at: number | null): DOMRect {
    if (node === null) {
        return new DOMRect();
    }

    return caretRectAt(node, Math.min(at ?? 0, node.textContent.length));
}
