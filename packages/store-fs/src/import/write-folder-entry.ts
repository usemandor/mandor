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
import { FolderImportTakenError } from './folder-import-taken-error.js';
import { newGroupKeys } from './new-group-keys.js';
import { ownFolderFingerprint } from './own-collection.js';
import type { WritableEntry } from './writable-entry.js';

/**
 * Writes one folder of the document on the route the mapper chose. A folder already there keeps
 * its order; its settings and scripts are the import's only while the fingerprint they were
 * written with still matches, so a person who edited any of them since is never overwritten: the
 * entry fails with `FolderImportTakenError` instead. Replacing (`overEdits`) writes what the
 * document brings over them.
 */
export async function writeFolderEntry(
    root: string,
    workspaceId: string,
    entry: WritableEntry,
    overEdits = false,
): Promise<void> {
    const fresh = await newGroupKeys(root, workspaceId, entry.route);
    const folder = await readFolderSettings(root, workspaceId, entry.route);
    const carried = carriedBy(entry);
    const origin = entry.resource.origin;
    const incoming = holdsSettings(carried);
    const byHand = editedByHand(folder, origin, ownFolderFingerprint(folder));

    if (byHand && incoming && !overEdits) {
        throw new FolderImportTakenError(entry.route);
    }

    if (byHand && !incoming) {
        await writeFolderSettings(root, workspaceId, entry.route, { name: entry.name });

        return;
    }

    // One write for what the import carries and the origin that owns it: a crash between the two
    // would leave an auth with no owner, and the next import would call it a person's.
    await writeFolderSettings(root, workspaceId, entry.route, {
        name: entry.name,
        ...fresh,
        ...(byHand ? replacingPatchOf(folder, carried) : settingsPatchOf(carried)),
        importOrigin: incoming ? claimOf(origin, ownFolderFingerprint(carried)) : undefined,
    });
}
