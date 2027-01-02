import { formatNumber, useLanguage, useMessages } from '@mandor/i18n';
import { SearchInput } from '@mandor/ui';
import { use } from 'react';

import { EventSourceContext, type EventSource } from './lib/event-source.js';

const TITLE_OF = {
    call: 'messages',
    stream: 'events',
} as const satisfies Record<EventSource, string>;

type EventsHeadProps = {
    /** How many the search leaves, while there is one. */
    found: number | undefined;
    query: string;
    /** How many the server sent, those no longer listed included. */
    total: number;
    onQueryChange: (query: string) => void;
};

/** The head of the events, as the one of the activity: how many came, and the line that finds one. */
export function EventsHead({ found, onQueryChange, query, total }: EventsHeadProps) {
    const labels = useMessages('requests');
    const language = useLanguage();
    const source = use(EventSourceContext);
    const counted = [...(found === undefined ? [] : [found]), total];

    return (
        <div
            className="flex h-header shrink-0 items-center justify-between gap-gap-control px-pad-panel"
            data-part="events-head"
        >
            <span className="flex min-w-0 items-center gap-gap-icon-text text-xs">
                <span className="shrink-0 font-semibold text-text-primary">
                    {labels(TITLE_OF[source])}
                </span>
                <span
                    className="truncate text-text-secondary tabular-nums"
                    data-part="events-count"
                >
                    {counted.map((count) => formatNumber(count, language)).join(' / ')}
                </span>
            </span>
            <SearchInput
                className="max-w-50 min-w-20 flex-1"
                label={labels('eventsSearch')}
                onValueChange={onQueryChange}
                placeholder={labels('eventsSearch')}
                value={query}
            />
        </div>
    );
}
