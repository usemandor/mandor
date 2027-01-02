import { ListRow, RowList, useRowWindow } from '@mandor/ui';
import { useRef, useState } from 'react';

import type { ActivityEntry } from '../../activity-entry.js';
import { entryUnder } from '../../lib/entry-under.js';
import { ActivityRow } from '../row/ActivityRow.js';

type ActivityLogProps = {
    entries: readonly ActivityEntry[];
    label: string;
    onSelect?: ((entryId: string) => void) | undefined;
    selectedId?: string | null | undefined;
};

/**
 * The bounded buffer of a resource as a timeline: only the rows on screen enter the DOM. It
 * holds entries, not messages: what each line looks like is the row of its kind to say, so
 * nothing here knows what a frame, a fault, or anything else in the timeline is made of. Scrolled
 * to the oldest, the last row ends a step above the edge of the card, as a section of the
 * sidebar ends below its last row. It knows which row the pointer is over, the one that mounts
 * its tooltips.
 */
export function ActivityLog({ entries, label, onSelect, selectedId }: ActivityLogProps) {
    const viewport = useRef<HTMLDivElement>(null);
    const [pointed, setPointed] = useState<string | null>(null);
    // The timeline reads top-down into the past: what just arrived lands on top, where the user
    // already is, and scrolling is what reaches the history. The buffer stays chronological — the
    // order of the export and of what the dock opens never changes; this is only the view.
    const entryAt = (row: number): ActivityEntry | undefined => entries[entries.length - 1 - row];
    const view = useRowWindow({
        count: entries.length,
        keyOf: (row) => entryAt(row)?.id ?? row,
        scroller: () => viewport.current,
    });

    return (
        <div
            aria-label={label}
            className="@container h-full min-h-0 min-w-0 overflow-x-hidden overflow-y-auto pb-gap-control"
            data-part="activity-log"
            onPointerLeave={() => {
                setPointed(null);
            }}
            onPointerOver={(event) => {
                const entryId = entryUnder(event.target);

                // A tooltip bubbles through here too, and is over no row: it keeps the last one.
                if (entryId !== null) {
                    setPointed(entryId);
                }
            }}
            ref={viewport}
            role="log"
        >
            <div data-part="activity-viewport" data-total-size={`${String(view.total)}px`}>
                <RowList
                    count={entries.length}
                    data-offset={`${String(view.drawn[0]?.start ?? 0)}px`}
                    data-part="activity-window"
                    label={label}
                    scrollTo={view.scrollTo}
                >
                    {view.drawn.map(({ index, key }) => {
                        const entry = entryAt(index);

                        if (entry === undefined) {
                            return null;
                        }

                        if (onSelect === undefined) {
                            return (
                                <ActivityRow
                                    entry={entry}
                                    key={key}
                                    pointed={entry.id === pointed}
                                />
                            );
                        }

                        const selected = entry.id === selectedId;

                        return (
                            <ListRow
                                className="border-x-0 ps-0"
                                density="line"
                                key={key}
                                onSelect={() => {
                                    onSelect(entry.id);
                                }}
                                selected={selected}
                            >
                                <ActivityRow entry={entry} pointed={entry.id === pointed} />
                            </ListRow>
                        );
                    })}
                </RowList>
            </div>
        </div>
    );
}
