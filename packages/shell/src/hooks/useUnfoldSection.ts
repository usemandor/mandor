import { use } from 'react';

import { SidebarSectionIdContext } from '../components/sidebar/sidebar-section-context.js';
import { shellStore } from '../shell-store.js';
import { foldedSections, withFolded } from '../sidebar/folded-sections.js';
import { sidebarSectionDeclarations } from '../sidebar/sidebar-section-registry.js';

/**
 * Opens the sidebar section this is drawn in, if it was folded. What a header action starts —
 * a new row being named, say — lives in the body, and a folded body shows nothing of it.
 */
export function useUnfoldSection(): () => void {
    const id = use(SidebarSectionIdContext);

    return () => {
        const { panels, setPanels } = shellStore.getState();

        const folded = foldedSections(panels.collapsedSections, sidebarSectionDeclarations.list());

        if (id === null || !folded.includes(id)) {
            return;
        }

        setPanels({ collapsedSections: withFolded(folded, id, true) });
    };
}
