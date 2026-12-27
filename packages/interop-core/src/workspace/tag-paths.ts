import { walkedFolders } from './walked-folders.js';
import type { WorkspaceCollectionSource } from './workspace-data.js';

/** What joins the names of a folder path into the one tag a document knows it by. */
export const TAG_SEPARATOR = ' / ';

/** The collections that hold a request, at their top or in a folder. */
export function collectionsWithItems(
    collections: readonly WorkspaceCollectionSource[],
): WorkspaceCollectionSource[] {
    return collections.filter(
        ({ folders, items }) =>
            items.length > 0 ||
            walkedFolders(folders, undefined).some(({ folder }) => folder.items.length > 0),
    );
}

/** The names a tag path holds, one per folder; a blank one opens none. */
export function tagPathOf(tag: string): string[] {
    return tag.split(TAG_SEPARATOR).filter((name) => name.trim() !== '');
}
