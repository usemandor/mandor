import { shellStore } from '../shell-store.js';
import { arrangedSections, movedSection } from './arranged-sections.js';
import { sectionDraft } from './section-draft.js';
import { sidebarSectionDeclarations } from './sidebar-section-registry.js';

/** The sections top down, as the person arranged them. */
export function sectionOrder(): string[] {
    const { sectionOrder: saved } = shellStore.getState().panels;

    return arrangedSections(sidebarSectionDeclarations.list(), saved).map((section) => section.id);
}

/** Stands a section at a place among the others; a move that leaves it there writes nothing. */
export function moveSection(id: string, at: number): void {
    const ids = sectionOrder();
    const moved = movedSection(ids, id, at);

    if (moved.some((other, index) => other !== ids[index])) {
        shellStore.getState().setPanels({ sectionOrder: moved });
    }
}

/** One place up with -1, one down with 1. */
export function nudgeSection(id: string, by: number): void {
    moveSection(id, sectionOrder().indexOf(id) + by);
}

export function resetSectionOrder(): void {
    shellStore.getState().setPanels({ sectionOrder: undefined });
}

/** Keeps the heights a line left behind, on top of those already kept. */
export function keepSectionHeights(heights: Record<string, number>): void {
    const { panels, setPanels } = shellStore.getState();

    if (Object.keys(heights).length > 0) {
        setPanels({ sectionHeights: { ...panels.sectionHeights, ...heights } });
    }
}

/** What was dragged is kept once the line is let go, not before. */
export function settleSectionDraft(): void {
    keepSectionHeights(sectionDraft.getState().heights);
    sectionDraft.setState({ heights: {} });
}

/** Gives the sections named back to their own content. */
export function resetSectionHeights(ids: readonly string[]): void {
    const { panels, setPanels } = shellStore.getState();
    const kept = Object.entries(panels.sectionHeights ?? {}).filter(([id]) => !ids.includes(id));

    setPanels({ sectionHeights: Object.fromEntries(kept) });
}

/** Order, heights and what is folded, as the app ships them. The open folders stay. */
export function restoreSectionLayout(): void {
    shellStore.getState().setPanels({
        collapsedSections: undefined,
        sectionHeights: undefined,
        sectionOrder: undefined,
    });
}
