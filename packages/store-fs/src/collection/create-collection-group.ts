import { childPath, reconciledOrder, slugSchema } from '@mandor/schema';

import { collectionEntries } from './collection-entries.js';
import { holderOf } from './collection-level.js';
import { arrangeOrder } from './collection-order.js';
import { folderDir } from './collection-path.js';
import { type FolderSettingsPatch, writeFolderSettings } from './write-folder-settings.js';
import { assertFreeName } from './free-name.js';
import { orderWith, orderWithFolder } from './ordered-names.js';

/**
 * What the caller chose before the group existed: the id it is filed under, which main draws or
 * an import already read, and the name a person reads. An id already taken is refused before
 * anything is written.
 */
export type NewCollectionGroup = {
    id: string;
    name: string;
    /** What it says of itself from the start, written in the same write as its name. */
    settings?: FolderSettingsPatch | undefined;
};

/** How the order of `parent` takes a new group: a collection last, a folder above the items. */
async function arrival(
    root: string,
    workspaceId: string,
    { parent, id }: { parent: string; id: string },
): Promise<(order: string[]) => string[]> {
    if (holderOf(parent) === 'root') {
        return (order) => orderWith(order, id);
    }

    const { folders, items } = await collectionEntries(folderDir(root, workspaceId, parent));

    return (order) => {
        const shown = reconciledOrder(order, [...folders, ...items]);

        return orderWithFolder(order, shown, { folders, name: id });
    };
}

/**
 * Makes an empty group under `parent` and answers with the path it took. A collection and a
 * folder are made the same way: the level of the path picks the file, and the parent's order
 * lists the newcomer, a folder after the folders already there. The name is data inside the file
 * and the id is the identity, so renaming never moves what a tab or a link already points at.
 */
export async function createCollectionGroup(
    root: string,
    workspaceId: string,
    parent: string,
    group: NewCollectionGroup,
): Promise<string> {
    const id = slugSchema.parse(group.id);
    const path = childPath(parent, id);

    await assertFreeName(root, workspaceId, path);

    // Read before the group is there: the level as it was, without the newcomer.
    const arranged = await arrival(root, workspaceId, { parent, id });

    await writeFolderSettings(root, workspaceId, path, {
        name: group.name,
        order: [],
        ...group.settings,
    });

    await arrangeOrder(root, workspaceId, parent, arranged);

    return path;
}
