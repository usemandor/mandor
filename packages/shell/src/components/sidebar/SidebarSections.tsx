import { useMemo } from 'react';

import { useDeclaredList } from '../../declare/useDeclared.js';
import { useShellStore } from '../../hooks/useShellStore.js';
import { arrangedSections } from '../../sidebar/arranged-sections.js';
import { withFolded } from '../../sidebar/folded-sections.js';
import { fillerOf, openSidesOf } from '../../sidebar/resized-sections.js';
import { sidebarSectionDeclarations } from '../../sidebar/sidebar-section-registry.js';
import { SectionSlot } from './SectionSlot.js';

type SidebarSectionsProps = {
    collapsed: readonly string[];
    onCollapsedChange: (ids: string[]) => void;
};

/**
 * Draws whatever registered a section, and nothing it knows by name, in the order the person left
 * them. Which ones are folded belongs to the session, so this only reports the change to whoever
 * writes it down.
 *
 * A section is as tall as what it holds, up to a cap past which its body scrolls, until a line is
 * dragged over it; then it keeps the height it was given. The one that fills takes whatever the
 * others leave, and the last open one does while that one is folded. In a window too low for all
 * of them they shrink to their title and two rows, and past that the whole lateral scrolls.
 *
 * What a section puts beside its title and what it puts under it are both the section's own:
 * they arrive from the registry, which is how code the shell cannot import gets to draw inside
 * it: each feature declares its `SidebarSection` in the tree.
 */
export function SidebarSections({ collapsed, onCollapsedChange }: SidebarSectionsProps) {
    const declared = useDeclaredList(sidebarSectionDeclarations);
    const saved = useShellStore((state) => state.panels.sectionOrder);
    const sections = useMemo(() => arrangedSections(declared, saved), [declared, saved]);
    const states = sections.map((section) => ({
        fills: section.fills === true,
        id: section.id,
        open: !collapsed.includes(section.id),
    }));
    const filler = fillerOf(states);

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-part="sidebar-sections">
            {sections.map((section, at) => {
                const { above, below } = openSidesOf(states, at - 1);

                return (
                    <SectionSlot
                        key={section.id}
                        onOpenChange={(opened) => {
                            if (!opened) {
                                section.onFold?.();
                            }

                            onCollapsedChange(withFolded(collapsed, section.id, opened));
                        }}
                        place={{
                            at,
                            count: sections.length,
                            fills: section.id === filler,
                            lined: at > 0 && above.length > 0 && below.length > 0,
                            open: states[at]?.open === true,
                        }}
                        section={section}
                    />
                );
            })}
        </div>
    );
}
