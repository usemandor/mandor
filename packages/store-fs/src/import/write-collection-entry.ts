import { readFolderSettings } from '../collection/read-folder-settings.js';
import { writeFolderSettings } from '../collection/write-folder-settings.js';
import { levelWrite } from './level-write.js';
import { newGroupKeys } from './new-group-keys.js';
import type { WritableEntry } from './writable-entry.js';

/**
 * Writes the collection the document arrives as, on the route the mapper chose, with its settings.
 * A collection already there with the same origin is updated; its settings, and apart from them
 * its responses, are the import's only while they still hash as they were claimed, so a part a
 * person set or edited stays theirs. Replacing (`overEdits`) writes what the document brings over
 * them.
 */
export async function writeCollectionEntry(
    root: string,
    workspaceId: string,
    entry: WritableEntry,
    overEdits = false,
): Promise<void> {
    const fresh = await newGroupKeys(root, workspaceId, entry.route);
    const collection = await readFolderSettings(root, workspaceId, entry.route);
    const { patch, importOrigin } = levelWrite('collection', collection, entry, overEdits);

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
