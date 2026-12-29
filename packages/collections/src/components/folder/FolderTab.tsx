import { useMessages } from '@mandor/i18n';
import { useDeclaredList, useResourceSection, useTab } from '@mandor/shell';
import { EmptyState, Tabs, TabsList, TabsPanel, TabsStrip, TabsTab } from '@mandor/ui';
import { useStore } from 'zustand';

import { collectionStore } from '../../collection-store.js';
import { folderSectionDeclarations } from '../../folder-section-declarations.js';
import { isOnItsWay, tabNode } from '../../lib/drawn-tree.js';
import { folderPartsOf } from '../../lib/folder-resource.js';
import { FolderTabAdd } from './FolderTabAdd.js';

/**
 * The tab of a collection or a folder: one section per section the app declared, in their
 * order. The section in sight is kept by what the tab shows, and the session saves it; one the
 * app did not declare reads as the first. A group that is gone leaves the tab open and says so,
 * once the tree of its workspace landed.
 */
export function FolderTab() {
    const messages = useMessages('collections');
    const { resource } = useTab();
    const parts = folderPartsOf(resource);
    const node = useStore(collectionStore, (state) =>
        parts === null ? null : tabNode(state, parts.path),
    );
    // Not on disk yet: no section reads what is not there, and the group is not called gone.
    const coming = useStore(collectionStore, (state) => isOnItsWay(state, parts?.path ?? ''));
    const sections = useDeclaredList(folderSectionDeclarations);
    const [chosen, choose] = useResourceSection(resource, '');
    const read = useStore(collectionStore, (state) => state.treeOf === parts?.workspaceId);

    if (coming || (node === null && !read)) {
        return null;
    }

    if (node === null || parts === null) {
        return (
            <FolderTabEmpty description={messages('goneReason')} title={messages('folderGone')} />
        );
    }

    const open = sections.find((section) => section.id === chosen)?.id ?? sections[0]?.id;

    if (open === undefined) {
        return <FolderTabEmpty description="" title={messages('folderNoSections')} />;
    }

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col" data-part="folder-tab">
            <Tabs name="folder" onValueChange={choose} value={open}>
                <TabsStrip>
                    <TabsList label={messages('folderSections')}>
                        {sections.map((section) => (
                            <TabsTab key={section.id} label={section.label} value={section.id} />
                        ))}
                    </TabsList>
                    <FolderTabAdd node={node} workspaceId={parts.workspaceId} />
                </TabsStrip>
                {sections.map((section) => (
                    <TabsPanel key={section.id} value={section.id}>
                        {section.body}
                    </TabsPanel>
                ))}
            </Tabs>
        </div>
    );
}

/** The tab with nothing to show: the group is gone, or the app declared no section. */
function FolderTabEmpty({ description, title }: { description: string; title: string }) {
    return (
        <div className="flex h-full min-h-0 flex-1 flex-col" data-part="folder-tab">
            <EmptyState description={description} icon="folder" title={title} />
        </div>
    );
}
