import { childPath, type CollectionNode, freeName, newId } from '@mandor/schema';
import { bridge, ancestorFolders, otherWorkspaceIsOpen, withFolders } from '@mandor/shell';

import { collectionStore } from '../collection-store.js';
import { changeCollectionFolders } from './collection-folders.js';
import { openItem } from './open-item.js';
import { siblingNames } from './sibling-names.js';
import { writeTreeAhead } from './write-ahead.js';

type NewCollectionNode = {
    /** The folder it hangs from. Empty is the top level, which makes a collection. */
    parent: string;
    /** The kind of the leaf being made. Nothing at all makes a folder. */
    itemKind: string | null;
    /** The word that says what it is, in the language of the window: «New request». */
    name: string;
};

/**
 * Makes a collection, a folder or an item at once, under the word that says what it is, numbered
 * past the ones already on screen: every click makes one. The window draws the id it is filed
 * under, which main refuses if it is taken, so the row is the real one from the start. A
 * collection or a folder leaves its row naming it; an item opens its tab once the disk holds it.
 */
export async function createCollectionNode(
    workspaceId: string,
    { itemKind, name, parent }: NewCollectionNode,
): Promise<void> {
    const id = newId();
    const path = childPath(parent, id);
    const { nodes } = collectionStore.getState();
    const request = { workspaceId, parent, id, name: freeName(name, siblingNames(nodes, parent)) };
    const made = writeTreeAhead(workspaceId, [
        {
            change: { kind: 'add', parent, node: newNode(path, request.name, itemKind) },
            write: () =>
                bridge.collections.create(itemKind === null ? request : { ...request, itemKind }),
            written: () => {
                openNew(workspaceId, path, itemKind);
            },
        },
    ]);

    showNew(workspaceId, path, itemKind);

    if (itemKind === null) {
        collectionStore.getState().nameJustMade(path);
    }

    if (!(await made) && collectionStore.getState().renaming === path) {
        collectionStore.getState().setRenaming(null);
    }
}

function newNode(path: string, name: string, itemKind: string | null): CollectionNode {
    if (itemKind !== null) {
        return { kind: 'item', itemKind, name, path, tags: [] };
    }

    return { kind: path.includes('/') ? 'folder' : 'collection', name, path, children: [] };
}

/** Opens what would hide the row just made; a new collection or folder stands open itself. */
function showNew(workspaceId: string, path: string, itemKind: string | null): void {
    const shown = itemKind === null ? [...ancestorFolders(path), path] : ancestorFolders(path);

    changeCollectionFolders(workspaceId, (open) => withFolders(open, shown));
}

function openNew(workspaceId: string, path: string, itemKind: string | null): void {
    if (itemKind !== null && !otherWorkspaceIsOpen(workspaceId)) {
        openItem(workspaceId, path, { itemKind });
    }
}
