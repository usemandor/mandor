import { fingerprintOf } from '@mandor/interop-core';
import { type FolderSettings, folderSettingsSchema, parseFolderSettings } from '@mandor/schema';
import { orderFile, readFolderSettings, readHashed, readTextOrNull } from '@mandor/store-fs';

import type { NodePlace } from './node-place.js';

type Held = { settings: FolderSettings; hash: string };

/** What a group says of itself: the order of what it holds changes with its children. */
const OWN_SETTINGS = folderSettingsSchema.omit({ order: true });

/** Where the file of a group is: a group just made has no id of its own to hand out yet. */
type GroupFile = Pick<NodePlace, 'found' | 'path'>;

/** What the file of a group says; one with no file says what an empty one would. */
async function settingsOf({ found, path }: GroupFile): Promise<FolderSettings> {
    const { repo, workspace } = found;
    const file = orderFile(repo.root, workspace.id, path);

    if ((await readTextOrNull(file)) === null) {
        return readFolderSettings(repo.root, workspace.id, path);
    }

    return (await readHashed(file, parseFolderSettings)).value;
}

/**
 * The settings of a collection or folder and their hash. A file nobody can read is refused, never
 * answered as an empty one. The hash speaks of what the group says of itself: the order of its
 * children is left out, so making one inside it keeps the read good.
 */
export async function heldSettings(place: GroupFile): Promise<Held> {
    const settings = await settingsOf(place);

    return { settings, hash: fingerprintOf(OWN_SETTINGS.parse(settings)) };
}

/** The hash the next update of a collection or folder hands back. */
export async function heldHash(place: GroupFile): Promise<string> {
    return (await heldSettings(place)).hash;
}
