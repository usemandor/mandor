import type { DocMode } from '../doc-view-state.js';

/**
 * The side a doc of this text opens on. A doc with nothing in it has nothing to read, so it
 * opens where something can be put into it; a doc with something in it opens where it can be
 * read. It is the text of the moment the tab is opened and never a list kept elsewhere: a doc
 * written into yesterday is a doc with something in it today.
 */
export function sideOfText(text: string): DocMode {
    return text === '' ? 'write' : 'read';
}
