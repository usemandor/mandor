import { useMessages } from '@mandor/i18n';

import { EventsList } from './EventsList.js';
import type { Heard, HeardEnding } from './lib/heard-context.js';

/** What the closing line says of each way an answer stops arriving. */
const ENDING_WORD = {
    closed: 'eventsClosed',
    cut: 'eventsCut',
    stopped: 'eventsStopped',
} as const satisfies Record<HeardEnding, string>;

type EventsViewProps = { listed: Heard };

/** The events of an answer and, under them, what was left out and how it ended. */
export function EventsView({ listed }: EventsViewProps) {
    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="response-events">
            <div className="min-h-0 flex-1">
                <EventsBody listed={listed} />
            </div>
            <EventsFoot listed={listed} />
        </div>
    );
}

function EventsBody({ listed }: EventsViewProps) {
    const labels = useMessages('requests');

    if (listed.events.length === 0) {
        return (
            <span className="block p-pad-panel text-xs text-text-secondary">
                {labels(listed.arriving ? 'eventsWaiting' : 'eventsNone')}
            </span>
        );
    }

    return <EventsList arriving={listed.arriving} events={listed.events} />;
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
