import { useMessages } from '@mandor/i18n';
import { RowList, useRowWindow } from '@mandor/ui';
import { use, useLayoutEffect, useRef } from 'react';

import { EventRow } from './EventRow.js';
import { EventChoiceContext } from './lib/event-choice.js';
import { EventSourceContext } from './lib/event-source.js';
import type { HeardEvent } from './lib/heard-events.js';

type EventsListProps = {
    events: readonly HeardEvent[];
    /** Whether more are on their way, which is when the list keeps to its end. */
    arriving: boolean;
};

/**
 * The events in the order they came, one line each and only the ones on screen in the DOM. The
 * one chosen opens in a card of its own, as the entry of the activity does. While they arrive, a reader at the end
 * stays at the end, and one reading further up is left where they are.
 */
export function EventsList({ arriving, events }: EventsListProps) {
    const labels = useMessages('requests');
    const viewport = useRef<HTMLDivElement>(null);
    const { chosen, choose, setListed } = use(EventChoiceContext);
    const source = use(EventSourceContext);
    const view = useRowWindow({
        count: events.length,
        followsEnd: arriving,
        keyOf: (index) => events[index]?.seq ?? index,
        scroller: () => viewport.current,
    });

    useLayoutEffect(() => {
        setListed(source);

        return () => {
            setListed(null);
        };
    }, [setListed, source]);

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
                                    onChoose={choose}
                                    open={chosen?.seq === event.seq}
                                />
                            </div>
                        );
                    })}
                </RowList>
            </div>
        </div>
    );
}
