import { readFolderSettings } from '../collection/read-folder-settings.js';
import { writeFolderSettings } from '../collection/write-folder-settings.js';
import {
    carriedBy,
    claimOf,
    holdsSettings,
    replacingPatchOf,
    editedByHand,
    settingsPatchOf,
} from './carried-settings.js';
import { newGroupKeys } from './new-group-keys.js';
import { ownFingerprint } from './own-collection.js';
import type { WritableEntry } from './writable-entry.js';

/**
 * Writes the collection the document arrives as, on the route the mapper chose, with its settings.
 * A collection already there with the same origin is updated; its settings are the import's only
 * while the fingerprint they were written with still matches, so one a person set or edited keeps
 * them, and the import only refreshes the name it answers to. Replacing (`overEdits`) writes what the document brings
 * over them.
 */
export async function writeCollectionEntry(
    root: string,
    workspaceId: string,
    entry: WritableEntry,
    overEdits = false,
): Promise<void> {
    const fresh = await newGroupKeys(root, workspaceId, entry.route);
    const collection = await readFolderSettings(root, workspaceId, entry.route);
    const origin = entry.resource.origin;

    const carried = carriedBy(entry);
    const byHand = editedByHand(collection, origin, ownFingerprint(collection));

    if (byHand && !(overEdits && holdsSettings(carried))) {
        await writeFolderSettings(root, workspaceId, entry.route, { name: entry.name });

        return;
    }

    // One write for what the import carries and the origin that owns it: a crash between the two
    // would leave an auth with no owner, and the next import would call it a person's.
    await writeFolderSettings(root, workspaceId, entry.route, {
        name: entry.name,
        ...fresh,
        ...(byHand ? replacingPatchOf(collection, carried) : settingsPatchOf(carried)),
        importOrigin: claimOf(origin, ownFingerprint({ name: entry.name, ...carried })),
    });
}
