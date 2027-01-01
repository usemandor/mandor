import { useMessages } from '@mandor/i18n';
import { RowList, useRemembered, useRowWindow } from '@mandor/ui';
import { useCallback, useRef } from 'react';

import { EventRow } from './EventRow.js';
import type { HeardEvent } from './lib/heard-events.js';

type EventsListProps = {
    events: readonly HeardEvent[];
    /** Whether more are on their way, which is when the list keeps to its end. */
    arriving: boolean;
};

/**
 * The events in the order they came, one line each and only the ones on screen in the DOM. One
 * is open at a time, as the entry of the activity is. While they arrive, a reader at the end
 * stays at the end, and one reading further up is left where they are.
 */
export function EventsList({ arriving, events }: EventsListProps) {
    const labels = useMessages('requests');
    const viewport = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useRemembered<number | null>('event-open', null);
    const view = useRowWindow({
        count: events.length,
        followsEnd: arriving,
        keyOf: (index) => events[index]?.seq ?? index,
        scroller: () => viewport.current,
    });
    const toggle = useCallback(
        (seq: number) => {
            setOpen(open === seq ? null : seq);
        },
        [open, setOpen],
    );

    return (
        <div
            className="h-full min-h-0 min-w-0 overflow-x-hidden overflow-y-auto"
            data-part="events-list"
            ref={viewport}
        >
            <div data-part="events-viewport" data-total-size={`${String(view.total)}px`}>
                <RowList
                    count={events.length}
                    data-offset={`${String(view.drawn[0]?.start ?? 0)}px`}
                    data-part="events-window"
                    label={labels('events')}
                    scrollTo={view.scrollTo}
                >
                    {view.drawn.map(({ index, key }) => {
                        const event = events[index];

                        if (event === undefined) {
                            return null;
                        }

                        return (
                            <div data-index={index} key={key} ref={view.measure}>
                                <EventRow
                                    event={event}
                                    onToggle={toggle}
                                    open={open === event.seq}
                                />
                            </div>
                        );
                    })}
                </RowList>
            </div>
        </div>
    );
}
