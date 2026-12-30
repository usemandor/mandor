import { SidebarSection, SidebarSectionActions, SidebarSectionBody } from '@mandor/shell';
import { foldWorkspaceDocs } from '../../lib/fold-workspace-docs.js';
import { DocsSidebar } from './DocsSidebar.js';
import { FoldDocsEntry } from './FoldDocsEntry.js';
import { NewDoc } from './NewDoc.js';
import { NewDocFolder } from './NewDocFolder.js';

/** The name the lateral files the section under, and the one its fold is remembered by. */
export const DOCS_SECTION_ID = 'docs';

type DocsSectionProps = {
    /** Where it sits among the other sections is of the app. */
    order: number;
};

/** Puts the notes of the workspace in the lateral while it is mounted. */
export function DocsSection({ order }: DocsSectionProps) {
    return (
        <SidebarSection
            id={DOCS_SECTION_ID}
            onFold={foldWorkspaceDocs}
            order={order}
            startsFolded
            title="docs:heading"
        >
            <SidebarSectionActions>
                <NewDocFolder />
                <NewDoc />
                <FoldDocsEntry />
            </SidebarSectionActions>
            <SidebarSectionBody>
                <DocsSidebar />
            </SidebarSectionBody>
        </SidebarSection>
    );
}
