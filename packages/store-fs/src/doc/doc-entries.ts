import { isDocName } from '@mandor/schema';

import { treeEntries } from '../tree/tree-entries.js';

/**
 * The files that open as a doc and the folders of one directory, read from the names alone.
 * Anything the reader would refuse —a directory ending in `.md`, a link, a name with a separator
 * in it— is left out.
 */
export async function docEntries(dir: string): Promise<{ docs: string[]; folders: string[] }> {
    const { files, folders } = await treeEntries(dir, isDocName);

    return { docs: files, folders };
}
