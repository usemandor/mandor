import { useMessages } from '@mandor/i18n';
import { useRemembered } from '@mandor/ui';
import { use, useMemo } from 'react';

import { EventsHead } from './EventsHead.js';
import { EventsList } from './EventsList.js';
import { useListedEvents } from './hooks/useListedEvents.js';
import { callEndingOf } from './lib/call-ending.js';
import { eventMatcherOf } from './lib/event-search.js';
import { EventSourceContext } from './lib/event-source.js';
import type { Heard, HeardEnding } from './lib/heard-context.js';

/** What the closing line says of each way an answer stops arriving. */
const ENDING_WORD = {
    closed: 'eventsClosed',
    cut: 'eventsCut',
    stopped: 'eventsStopped',
} as const satisfies Record<HeardEnding, string>;

type EventsViewProps = { listed: Heard };

/**
 * The events of an answer under how many came and what finds one, and below them what was left out
 * and how it ended.
 */
export function EventsView({ listed }: EventsViewProps) {
    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="response-events">
            <EventsBody listed={listed} />
            <EventsFoot listed={listed} />
        </div>
    );
}

function EventsBody({ listed }: EventsViewProps) {
    const labels = useMessages('requests');

    if (listed.events.length === 0) {
        return (
            <span className="block flex-1 p-pad-panel text-xs text-text-secondary">
                {labels(listed.arriving ? 'eventsWaiting' : 'eventsNone')}
            </span>
        );
    }

    return <FoundEvents listed={listed} />;
}

/** The events the search leaves, all of them while nothing is searched for. */
function FoundEvents({ listed }: EventsViewProps) {
    const source = use(EventSourceContext);
    const [query, setQuery] = useRemembered('events-query', '');
    const matches = useMemo(() => eventMatcherOf(query), [query]);
    const searching = query.trim() !== '';
    const found = useMemo(
        () => (searching ? listed.events.filter(matches) : listed.events),
        [listed.events, matches, searching],
    );
    const last = listed.events.at(-1);
    // The end of a call is a line of its list, and no message of it.
    const ended = last !== undefined && callEndingOf(last, source) !== undefined;
    const total = listed.dropped + listed.events.length - Number(ended);

    useListedEvents();

    // A call refused before any message: there is nothing to count nor to find.
    if (total === 0) {
        return <EventsList arriving={listed.arriving} events={listed.events} />;
    }

    return (
        <>
            <EventsHead
                found={searching ? found.length : undefined}
                onQueryChange={setQuery}
                query={query}
                total={total}
            />
            <div className="min-h-0 flex-1">
                <ShownEvents arriving={listed.arriving} events={found} />
            </div>
        </>
    );
}

function ShownEvents({ arriving, events }: Pick<Heard, 'arriving' | 'events'>) {
    const labels = useMessages('requests');

    if (events.length === 0) {
        return (
            <span className="block p-pad-panel text-xs text-text-secondary">
                {labels('eventsNoMatch')}
            </span>
        );
    }

    return <EventsList arriving={arriving} events={events} />;
}

/** One gray line, drawn only when there is something to say: stopping is no fault. */
function EventsFoot({ listed }: EventsViewProps) {
    const labels = useMessages('requests');
    const { dropped, ending, oversized } = listed;
    const notes = [
        ending === undefined ? null : labels(ENDING_WORD[ending]),
        dropped === 0 ? null : labels('eventsDropped', { count: dropped }),
        oversized === 0 ? null : labels('eventsOversized', { count: oversized }),
    ].filter((note) => note !== null);

    if (notes.length === 0) {
        return null;
    }

    return (
        <p
            className="flex h-row shrink-0 items-center border-t border-border-subtle px-pad-panel text-xs text-text-secondary"
            data-part="response-events-foot"
        >
            <span className="min-w-0 truncate">{notes.join(' · ')}</span>
        </p>
    );
}
