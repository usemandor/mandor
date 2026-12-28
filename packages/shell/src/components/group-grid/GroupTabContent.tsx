import { useKeptScroll, ViewMemoryContext } from '@mandor/ui';
import type { DockviewGroupPanel, DockviewPanelApi } from 'dockview';
import { useRef, type PropsWithChildren } from 'react';

import type { TabParams } from '../../grid/dockview-layout.js';
import { useGroupGrid } from '../../grid/group-grid-scope.js';
import { usePanelVisible } from '../../hooks/usePanelVisible.js';
import { useTabKind } from '../../hooks/useTabKind.js';
import { useTabMemory } from '../../hooks/useTabMemory.js';
import { TabProvider } from '../../tab/tab-context.js';
import { FaultBoundary } from '../fault/FaultBoundary.js';

/** What the content reads of the panel dockview hands it: the tab, its group, whether it shows. */
type PanelApi = Pick<DockviewPanelApi, 'id' | 'isVisible' | 'onDidVisibilityChange'> & {
    group: Pick<DockviewGroupPanel, 'id'>;
};

type GroupTabContentProps = {
    api: PanelApi;
    params: TabParams;
};

/**
 * What a group shows: whatever the kind of its tab in front draws. The view keeps one of these
 * for every tab it has shown, so the body is drawn only while its panel is on screen: a window
 * with twenty tabs open is three editors. What the reader would miss, the tab remembers.
 *
 * A tab that throws while it draws is left as a state of failure and takes nothing else with it;
 * it draws again when the resource it shows changes. The tab reads itself with `useTab`.
 */
export function GroupTabContent({ api, params }: GroupTabContentProps) {
    const { onCloseTab } = useGroupGrid();
    const kind = useTabKind(params.kind);
    const visible = usePanelVisible(api);

    if (!visible) {
        return null;
    }

    return (
        <FaultBoundary
            onClose={() => {
                onCloseTab(api.group.id, api.id);
            }}
            resetKeys={[params.resource]}
            scope="tab"
        >
            <TabProvider value={{ resource: params.resource, tabId: api.id }}>
                <ShownTab panel={api}>{kind?.body}</ShownTab>
            </TabProvider>
        </FaultBoundary>
    );
}

/**
 * The body on screen, over the memory its tab keeps for the next time: what was written and where
 * it was scrolled to. The box around it takes no part in the layout.
 */
function ShownTab({ children, panel }: PropsWithChildren<{ panel: PanelApi }>) {
    const memory = useTabMemory(panel.id, panel);
    const view = useRef<HTMLDivElement>(null);

    useKeptScroll(view, memory, 'tab');

    return (
        <ViewMemoryContext value={memory}>
            <div className="contents" data-part="tab-view" ref={view}>
                {children}
            </div>
        </ViewMemoryContext>
    );
}
