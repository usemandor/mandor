/**
 * Replaces the current contenteditable selection with plain text through the browser's own
 * editing, so Ctrl+Z gives back what stood there. Answers whether the browser did it: its edit
 * announces itself with an `input` event, and one written here by hand announces nothing.
 */
export function insertPlainText(element: HTMLElement, text: string): boolean {
    const selection = window.getSelection();
    const range = selection?.rangeCount === 0 ? undefined : selection?.getRangeAt(0);

    if (range === undefined || !element.contains(range.commonAncestorContainer)) {
        element.append(document.createTextNode(text));

        return false;
    }

    if (editedByBrowser(text)) {
        return true;
    }

    const node = document.createTextNode(text);

    range.deleteContents();
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(range);

    return false;
}

/**
 * Asks the browser to write over the selection; it refuses, among others, from inside an edit of
 * its own. Text with line breaks goes in as escaped markup: `insertText` adds a break of its own
 * after the last line, and that one would be read back as part of the value.
 */
function editedByBrowser(text: string): boolean {
    if (!('execCommand' in document)) {
        return false;
    }

    const lines = /[\r\n]/u.test(text);
    const command = lines ? 'insertHTML' : 'insertText';
    const written = lines ? text.replaceAll('&', '&amp;').replaceAll('<', '&lt;') : text;

    // Deprecated and still the only edit that enters the history a field keeps.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    return document.execCommand(command, false, written);
}
