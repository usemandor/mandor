import { useMemo } from 'react';

import { useDeclaredList } from '../declare/useDeclared.js';
import { foldedSections } from '../sidebar/folded-sections.js';
import { sidebarSectionDeclarations } from '../sidebar/sidebar-section-registry.js';
import { useShellStore } from './useShellStore.js';

/** The sections of the lateral that stand folded, as `foldedSections` reads them. */
export function useFoldedSections(): readonly string[] {
    const saved = useShellStore((state) => state.panels.collapsedSections);
    const sections = useDeclaredList(sidebarSectionDeclarations);

    return useMemo(() => foldedSections(saved, sections), [saved, sections]);
}
