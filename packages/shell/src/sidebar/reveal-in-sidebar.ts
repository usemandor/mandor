import type { ShellStore } from '../shell-store.js';
import { foldedSections, withFolded } from './folded-sections.js';
import { sidebarSectionDeclarations } from './sidebar-section-registry.js';

/**
 * Shows the row of a resource in its section of the sidebar: the section opens if it was folded,
 * and the section goes to the row. The palette asks it for the tab in front; a bar of a tab asks
 * it before an act that happens on the row, such as renaming it.
 */
export function revealInSidebar(state: ShellStore, section: string, resource: string): void {
    const saved = state.panels.collapsedSections;
    const folded = foldedSections(saved, sidebarSectionDeclarations.list());

    state.setPanels({ collapsedSections: withFolded(folded, section, true) });
    state.setRevealing(resource);
}
