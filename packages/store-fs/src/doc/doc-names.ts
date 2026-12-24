import { isDocName } from '@mandor/schema';

import { entriesOrNone } from '../disk/directory-entries.js';
import { docsDir } from './doc-path.js';

/**
 * The files of a workspace that open as a doc, read from the names alone. Anything the reader
 * would refuse —a directory ending in `.md`, a name with a separator in it— is left out.
 */
export async function docNames(root: string, workspaceId: string): Promise<string[]> {
    const entries = await entriesOrNone(docsDir(root, workspaceId));

    return entries
        .filter((entry) => entry.isFile() && isDocName(entry.name))
        .map((entry) => entry.name);
}
