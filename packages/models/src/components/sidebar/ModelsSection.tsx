import { SidebarSection, SidebarSectionActions, SidebarSectionBody } from '@mandor/shell';

import { foldWorkspaceModels } from '../../lib/fold-workspace-models.js';
import { FoldModelsEntry } from './FoldModelsEntry.js';
import { ModelsSidebar } from './ModelsSidebar.js';
import { NewModel } from './NewModel.js';
import { NewModelFolder } from './NewModelFolder.js';

/** The name the lateral files the section under, and the one its fold is remembered by. */
export const MODELS_SECTION_ID = 'models';

type ModelsSectionProps = {
    /** Where it sits among the other sections is of the app. */
    order: number;
};

/** Puts the models of the workspace in the lateral while it is mounted. */
export function ModelsSection({ order }: ModelsSectionProps) {
    return (
        <SidebarSection
            id={MODELS_SECTION_ID}
            onFold={foldWorkspaceModels}
            order={order}
            startsFolded
            title="models:heading"
        >
            <SidebarSectionActions>
                <NewModelFolder />
                <NewModel />
                <FoldModelsEntry />
            </SidebarSectionActions>
            <SidebarSectionBody>
                <ModelsSidebar />
            </SidebarSectionBody>
        </SidebarSection>
    );
}
