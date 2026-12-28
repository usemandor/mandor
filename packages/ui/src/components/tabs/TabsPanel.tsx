import { Tabs as TabsPrimitive } from 'radix-ui';
import { use, useRef, type PropsWithChildren } from 'react';

import { useKeptScroll } from '../../hooks/useKeptScroll.js';
import { useSectionMemory } from '../../hooks/useSectionMemory.js';
import { ViewMemoryContext } from '../../lib/view-memory-context.js';
import type { ViewMemory } from '../../lib/view-memory.js';
import { useOpenSection, useStripName } from './tabs-scope.js';
import { useOpenedOnce } from './useOpenedOnce.js';

type TabsPanelProps = PropsWithChildren<{
    value: string;
}>;

/**
 * What one section shows. Inside a tab only the open one is mounted: what the reader would miss
 * in the others — text half written, its history, the caret, folds — the tab remembers, and a
 * section nobody looks at builds no editor and keeps no service of one running. Anywhere else,
 * such as a dialog, nothing remembers, so a section once open stays mounted and hides itself.
 * In a tab, where the section was scrolled to is found again as well.
 */
export function TabsPanel({ children, value }: TabsPanelProps) {
    const shown = useOpenSection() === value;
    const strip = useStripName();
    const tab = use(ViewMemoryContext);
    const panel = useRef<HTMLDivElement>(null);

    useKeptScroll(panel, shown ? tab : null, `section:${strip}:${value}`);

    return (
        <TabsPrimitive.Content
            className="min-h-0 min-w-0 flex-1"
            data-part="tabs-section"
            forceMount
            hidden={!shown}
            ref={panel}
            value={value}
        >
            <SectionContent section={value} shown={shown}>
                {children}
            </SectionContent>
        </TabsPrimitive.Content>
    );
}

type SectionContentProps = PropsWithChildren<{ section: string; shown: boolean }>;

/** The body of a section: in a tab while it is open, elsewhere from its first opening on. */
function SectionContent({ children, section, shown }: SectionContentProps) {
    const tab = use(ViewMemoryContext);
    const opened = useOpenedOnce(shown);

    if (tab === null) {
        return opened ? children : null;
    }

    if (!shown) {
        return null;
    }

    return (
        <SectionInTab section={section} tab={tab}>
            {children}
        </SectionInTab>
    );
}

type SectionInTabProps = PropsWithChildren<{ section: string; tab: ViewMemory }>;

/** The open section of a tab, over a memory of its own inside the tab's. */
function SectionInTab({ children, section, tab }: SectionInTabProps) {
    const strip = useStripName();
    const memory = useSectionMemory(tab, `${strip}:${section}`);

    return <ViewMemoryContext value={memory}>{children}</ViewMemoryContext>;
}
