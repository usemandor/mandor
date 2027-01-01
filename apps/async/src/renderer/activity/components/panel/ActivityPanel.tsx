import { useMessages } from '@mandor/i18n';
import { usePaneLayout, type PaneLayout } from '@mandor/shell';
import type { ResourceUri } from '@mandor/schema';
import { Card, SplitHalf, SplitPane } from '@mandor/ui';
import { useMemo, useState, type PropsWithChildren } from 'react';
import { useStore } from 'zustand';

import type { ActivityEntry } from '../../activity-entry.js';
import { activityStore } from '../../activity-store.js';
import { TimelineConnectionContext } from '../../connection-of-timeline.js';
import { DockCloseContext } from '../../dock-close.js';
import { useActivityStore } from '../../hooks/useActivityStore.js';
import { useChosenEntry } from '../../hooks/useChosenEntry.js';
import { useSchemaOffenders } from '../../hooks/useSchemaOffenders.js';
import {
    liveOperationsStore,
    NO_LIVE_OPERATIONS,
} from '../../../operation-composer/live-operations-store.js';
import { selectDroppedFor } from '../../select-dropped-for.js';
import { selectNarrowingFor } from '../../select-narrowing-for.js';
import {
    narrowTimeline,
    SHOW_ALL_NARROWING,
    standingNarrowing,
} from '../../lib/timeline-narrowing.js';
import { ActivityDetail } from '../dock/ActivityDetail.js';

import { ActivityDropped } from './ActivityDropped.js';
import { ActivityEmpty } from './ActivityEmpty.js';
import { ActivityFoot } from './ActivityFoot.js';
import { ActivityHead } from './ActivityHead.js';
import { ActivityLog } from './ActivityLog.js';
import { LiveOperations } from './LiveOperations.js';
import { LiveSubscriptions } from './LiveSubscriptions.js';

/**
 * The dock is 208px of a panel that stands some six hundred tall, so the timeline keeps the
 * rest of it to begin with.
 */
const TIMELINE_SHARE = 65;

/**
 * The dock stands across the way the message and the activity stand: under the activity while
 * they are side by side, beside it once they are one over the other, so each keeps its room.
 */
const DOCK_DIRECTION = {
    horizontal: 'row',
    vertical: 'column',
} as const satisfies Record<PaneLayout, 'column' | 'row'>;

/**
 * The share the user last set, for as long as the window lives: closing the dock keeps it,
 * closing the window throws it away. Session-wide, so two connection tabs argue about one dock
 * the same way they argue about the width of the sidebar.
 */
let dockShare = TIMELINE_SHARE;

type ActivityPanelProps = PropsWithChildren<{
    /** The connection whose live operations stand over the timeline; none when it has no such list. */
    connectionId?: string | undefined;
    entries: readonly ActivityEntry[];
    /** Clears what the timeline holds, where the entries come from. */
    onClear: () => void;
    /** Writes the timeline out of the app, where the user says. */
    onExport: () => void;
    /** The resource the timeline is filed under: the narrowing the head set lives beside it. */
    resource: ResourceUri;
    label: string;
    resizeLabel: string;
}>;

/**
 * The timeline of a resource in its card, with the dock of the chosen entry in a card of its own
 * under it, the gutter between them. The dock exists only while a line is marked: clicking one
 * opens it, clicking it again closes it, and its own band carries the way out for whoever never
 * guesses the second click. What the dock draws is the detail of the chosen entry, picked by its
 * kind.
 */
export function ActivityPanel({
    children,
    connectionId,
    entries,
    label,
    onClear,
    onExport,
    resource,
    resizeLabel,
}: ActivityPanelProps) {
    const { selected, select, close } = useChosenEntry(entries, resource);
    const [split, setSplit] = useState(dockShare);
    const layout = usePaneLayout();
    const kept = useActivityStore(selectNarrowingFor(resource));
    const alive = useStore(
        liveOperationsStore,
        (state) => state.byConnection[connectionId ?? ''] ?? NO_LIVE_OPERATIONS,
    );
    const narrowing = useMemo(
        () => standingNarrowing(kept, entries, alive),
        [kept, entries, alive],
    );
    const dropped = useActivityStore(selectDroppedFor(resource));
    const offenders = useSchemaOffenders(entries, narrowing.schemaOnly);
    // The foot counts what the connection moved, the timeline draws what the head leaves it:
    // one narrowing never rewrites the other.
    const visible = useMemo(
        () => narrowTimeline(entries, narrowing, offenders),
        [entries, narrowing, offenders],
    );
    const hidden = entries.length - visible.length;

    /** Clearing is the reader closing the entry too: nothing it showed stays. */
    function onCleared(): void {
        close();
        onClear();
    }

    /** The dock remembers its share past its own closing, so reopening lands where it left. */
    function onSplitChange(next: number): void {
        dockShare = next;
        setSplit(next);
    }

    /** Lifting the filter is drawing everything again: a view never touched the buffer. */
    function onShowAll(): void {
        activityStore.getState().setNarrowing(resource, { ...SHOW_ALL_NARROWING });
    }

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="activity-panel">
            <SplitPane
                className="min-h-0 flex-1"
                collapsed={selected === undefined}
                direction={DOCK_DIRECTION[layout]}
                gap="gutter"
                label={resizeLabel}
                onValueChange={onSplitChange}
                value={split}
            >
                <SplitHalf>
                    <Card aria-label={label}>
                        <ActivityHead
                            entries={entries}
                            narrowing={narrowing}
                            onClear={onCleared}
                            onNarrowingChange={(next) => {
                                activityStore.getState().setNarrowing(resource, next);
                            }}
                            onExport={onExport}
                        >
                            {children}
                        </ActivityHead>
                        <LiveOperations connectionId={connectionId} />
                        <LiveSubscriptions connectionId={connectionId} resource={resource} />
                        <ActivityDropped count={dropped} />
                        <div className="relative min-h-0 flex-1" data-part="activity-body">
                            <TimelineConnectionContext value={connectionId}>
                                <ActivityLog
                                    entries={visible}
                                    label={label}
                                    onSelect={select}
                                    selectedId={selected?.id ?? null}
                                />
                            </TimelineConnectionContext>
                            <ActivityEmpty count={entries.length} />
                        </div>
                        <ActivityFoot hidden={hidden} onShowAll={onShowAll} />
                    </Card>
                </SplitHalf>
                <DockHalf entry={selected} onClose={close} />
            </SplitPane>
        </div>
    );
}

/**
 * The half of the dock exists only while a line is marked. It is a card apart from the timeline,
 * and every detail draws its band over itself: the way out reaches the band from here.
 */
function DockHalf({ entry, onClose }: { entry: ActivityEntry | undefined; onClose: () => void }) {
    const messages = useMessages('connections');

    if (entry === undefined) {
        return null;
    }

    return (
        <SplitHalf>
            <Card aria-label={messages('activityDetail')}>
                <DockCloseContext value={onClose}>
                    <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="activity-dock">
                        <ActivityDetail entry={entry} />
                    </div>
                </DockCloseContext>
            </Card>
        </SplitHalf>
    );
}
