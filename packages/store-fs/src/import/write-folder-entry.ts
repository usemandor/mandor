import { collectionPlace } from '@mandor/schema';

import { createCollectionFolder } from '../collection/create-collection-folder.js';
import { readFolderSettings } from '../collection/read-folder-settings.js';
import { writeFolderSettings } from '../collection/write-folder-settings.js';
import {
    carriedBy,
    claimOf,
    holdsSettings,
    replacingPatchOf,
    setByHand,
    settingsPatchOf,
} from './carried-settings.js';
import { createUnlessTaken } from './create-unless-taken.js';
import { FolderImportTakenError } from './folder-import-taken-error.js';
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
    const { parent, name: id } = collectionPlace(entry.route);

    await createUnlessTaken(() =>
        createCollectionFolder(root, workspaceId, parent, { id, name: entry.name }),
    );

    const folder = await readFolderSettings(root, workspaceId, entry.route);
    const carried = carriedBy(entry);
    const origin = entry.resource.origin;
    const incoming = holdsSettings(carried);
    const byHand = setByHand(folder, origin, ownFolderFingerprint(folder));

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
        ...(byHand ? replacingPatchOf(folder, carried) : settingsPatchOf(carried)),
        importOrigin: incoming ? claimOf(origin, ownFolderFingerprint(carried)) : undefined,
    });
}
