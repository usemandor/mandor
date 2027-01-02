import { useLanguage, useMessages } from '@mandor/i18n';
import { ArrowInboundIcon } from '@mandor/icons';
import { ActivityMark, ListRow, RowLabel } from '@mandor/ui';
import { memo } from 'react';

import { formatArrival } from './lib/format-arrival.js';
import type { HeardEvent } from './lib/heard-events.js';

/** How much of an event its line reads: the rest is cut by the line anyway. */
const LINE_CHARACTERS = 300;

type EventRowProps = {
    event: HeardEvent;
    open: boolean;
    onChoose: (event: HeardEvent) => void;
};

/** One event in its line; all it carries is read in the detail the line opens. */
export const EventRow = memo(function EventRow({ event, open, onChoose }: EventRowProps) {
    const labels = useMessages('requests');

    return (
        <div data-part="event-row">
            <ListRow
                className="border-x-0 ps-0"
                density="line"
                onSelect={() => {
                    onChoose(event);
                }}
                selected={open}
            >
                <div
                    className="flex h-row min-w-0 flex-1 items-center gap-gap-control px-pad-panel text-xs tabular-nums"
                    data-part="event-line"
                >
                    <ActivityMark label={labels('eventReceived')} tone="inbound">
                        <ArrowInboundIcon />
                    </ActivityMark>
                    <EventName name={event.event} />
                    <RowLabel>
                        {event.data.slice(0, LINE_CHARACTERS).replace(/\s+/gu, ' ')}
                    </RowLabel>
                    <EventTime at={event.at} />
                </div>
            </ListRow>
        </div>
    );
});

function EventName({ name }: { name: string | undefined }) {
    if (name === undefined) {
        return null;
    }

    return (
        <span className="max-w-40 shrink-0 truncate text-text-secondary" data-part="event-name">
            {name}
        </span>
    );
}

function EventTime({ at }: { at: number | undefined }) {
    const language = useLanguage();

    if (at === undefined) {
        return null;
    }

    return (
        <time
            className="w-14 shrink-0 text-end text-text-secondary"
            dateTime={new Date(at).toISOString()}
        >
            {formatArrival(at, language)}
        </time>
    );
}
