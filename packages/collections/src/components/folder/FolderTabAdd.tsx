import type { CollectionNode } from '@mandor/schema';
import { AddMenu, revealInSidebar, shellStore, useTab } from '@mandor/shell';

import { CollectionAddItems } from '../menu/CollectionAddItems.js';
import { COLLECTIONS_SECTION_ID } from '../sidebar/CollectionsSection.js';

type FolderTabAddProps = { node: CollectionNode; workspaceId: string };

/**
 * The add of the tab of a collection or a folder, at the end of its strip. What it makes is made
 * in the tree, so the line of the group comes into view first.
 */
export function FolderTabAdd({ node, workspaceId }: FolderTabAddProps) {
    const { resource } = useTab();

    return (
        <span className="ms-auto flex shrink-0 items-center" data-part="folder-tab-add">
            <AddMenu tabIndex={0}>
                <CollectionAddItems
                    node={node}
                    onReachRow={() => {
                        revealInSidebar(shellStore.getState(), COLLECTIONS_SECTION_ID, resource);
                    }}
                    workspaceId={workspaceId}
                />
            </AddMenu>
        </span>
    );
}
