import { originName, shellStore, shownTabId } from '@mandor/shell';

import { FOLDER_TAB_KIND } from '../folder-section-declarations.js';
import { folderResource } from './folder-resource.js';
import { showCollectionTab } from './show-collection-tab.js';

/** The id of the tab of a folder: one per group of the tree, whatever group it was opened in. */
export function folderTabId(workspaceId: string, path: string): string {
    return `${FOLDER_TAB_KIND}-${workspaceId}-${path}`;
}

/**
 * Opens the tab of a collection or a folder, or brings it forward when it is open. A section
 * asked for becomes the one in sight; without one the tab keeps the one it had. Answers the
 * resource of the tab.
 */
export function openFolderTab(
    workspaceId: string,
    path: string,
    section?: string,
    { aside = false }: { aside?: boolean } = {},
): string {
    const resource = folderResource(originName(), workspaceId, path);
    const id = shownTabId(FOLDER_TAB_KIND, resource, folderTabId(workspaceId, path));

    showCollectionTab({ id, kind: FOLDER_TAB_KIND, resource }, { aside });

    // After the tab is in the grid: opening one lets go of the sections nothing shows.
    if (section !== undefined) {
        shellStore.getState().setSection(resource, section);
    }

    return resource;
}
