import { SidebarSection, SidebarSectionActions, SidebarSectionBody } from '@mandor/shell';
import { useLayoutEffect, useMemo } from 'react';

import { ComponentsContext, type Components } from '../../lib/components-context.js';
import { foldWorkspaceModels } from '../../lib/fold-workspace-models.js';
import { listResponses } from '../../lib/response-listing.js';
import { FoldModelsEntry } from './FoldModelsEntry.js';
import { ModelsSidebar } from './ModelsSidebar.js';
import { MODELS_SECTION_ID } from './ModelsSection.js';
import { NewComponent } from './NewComponent.js';

type ComponentsSectionProps = Components & {
    /** Where it sits among the other sections is of the app. */
    order: number;
};

/**
 * Puts the components of the workspace in the lateral while it is mounted: its models and its
 * shared responses, in the same folders. It stands where the models did, under the same fold.
 */
export function ComponentsSection({ order, statusTone }: ComponentsSectionProps) {
    const components = useMemo(() => ({ statusTone }), [statusTone]);

    useLayoutEffect(() => listResponses(), []);

    return (
        <SidebarSection
            id={MODELS_SECTION_ID}
            onFold={foldWorkspaceModels}
            order={order}
            startsFolded
            title="models:componentsHeading"
        >
            <SidebarSectionActions>
                <NewComponent />
                <FoldModelsEntry />
            </SidebarSectionActions>
            <SidebarSectionBody>
                <ComponentsContext value={components}>
                    <ModelsSidebar />
                </ComponentsContext>
            </SidebarSectionBody>
        </SidebarSection>
    );
}
