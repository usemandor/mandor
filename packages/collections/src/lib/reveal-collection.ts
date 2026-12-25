import { originName, revealInSidebar, shellStore } from '@mandor/shell';

import { COLLECTIONS_SECTION_ID } from '../components/sidebar/CollectionsSection.js';
import { folderResource } from './folder-resource.js';

/**
 * Takes the person to a collection of any workspace: the workspace comes on screen and the sidebar
 * goes to the line. With no collection, only the workspace. No tab is opened and nothing is
 * focused.
 */
export function revealCollection(workspaceId: string, collection: string | null): void {
    shellStore.getState().setActiveWorkspace(workspaceId);

    if (collection !== null) {
        const resource = folderResource(originName(), workspaceId, collection);

        revealInSidebar(shellStore.getState(), COLLECTIONS_SECTION_ID, resource);
    }
}
