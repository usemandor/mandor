import { readFolderSettings } from '../collection/read-folder-settings.js';
import { writeFolderSettings } from '../collection/write-folder-settings.js';
import { FolderImportTakenError } from './folder-import-taken-error.js';
import { levelWrite } from './level-write.js';
import { newGroupKeys } from './new-group-keys.js';
import type { WritableEntry } from './writable-entry.js';

/**
 * Writes one folder of the document on the route the mapper chose. A folder already there keeps
 * its order; its settings, and apart from them its responses, are the import's only while they
 * still hash as they were claimed. Where the document changes what a person holds and there is
 * nothing else of the folder to follow it in, the entry fails with `FolderImportTakenError`.
 * Replacing (`overEdits`) writes what the document brings over them.
 */
export async function writeFolderEntry(
    root: string,
    workspaceId: string,
    entry: WritableEntry,
    overEdits = false,
): Promise<void> {
    const fresh = await newGroupKeys(root, workspaceId, entry.route);
    const folder = await readFolderSettings(root, workspaceId, entry.route);
    const { patch, importOrigin, refused } = levelWrite('folder', folder, entry, overEdits);

    if (refused) {
        throw new FolderImportTakenError(entry.route);
    }

    if (patch === undefined) {
        await writeFolderSettings(root, workspaceId, entry.route, { name: entry.name });

        return;
    }

    // One write for what the import carries and the origin that owns it: a crash between the two
    // would leave an auth with no owner, and the next import would call it a person's.
    await writeFolderSettings(root, workspaceId, entry.route, {
        name: entry.name,
        ...fresh,
        ...patch,
        importOrigin,
    });
}
