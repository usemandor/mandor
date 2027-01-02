import { formatBytes, useLanguage, useMessages } from '@mandor/i18n';
import { ListRow, RowLabel } from '@mandor/ui';
import { memo, use, useMemo } from 'react';

import { EventMark } from './EventMark.js';
import { callEndingOf, statusNameOf, type CallEnding } from './lib/call-ending.js';
import { EventSourceContext } from './lib/event-source.js';
import { eventBytesOf } from './lib/event-weight.js';
import { formatArrival } from './lib/format-arrival.js';
import type { HeardEvent } from './lib/heard-events.js';

/** How much of an event its line reads: the rest is cut by the line anyway. */
const LINE_CHARACTERS = 300;

const COLUMN = 'w-14 shrink-0 text-end text-text-secondary';

type EventRowProps = {
    event: HeardEvent;
    open: boolean;
    onChoose: (event: HeardEvent) => void;
};

/**
 * One event in its line, in the columns of the activity: the mark, what it carries, its weight and
 * its moment. All it carries is read in the detail the line opens.
 */
export const EventRow = memo(function EventRow({ event, open, onChoose }: EventRowProps) {
    const source = use(EventSourceContext);
    const ending = useMemo(() => callEndingOf(event, source), [event, source]);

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
                    <EventMark ended={ending !== undefined} />
                    <EventText ending={ending} event={event} />
                    <EventWeight ended={ending !== undefined} event={event} />
                    <EventTime at={event.at} />
                </div>
            </ListRow>
        </div>
    );
});

/** What the line reads: what the server sent or, of a call it refused, how it ended and why. */
function EventText({ ending, event }: { ending: CallEnding | undefined; event: HeardEvent }) {
    const labels = useMessages('requests');

    if (ending !== undefined) {
        const said = [labels('callEnded'), statusNameOf(ending), ending.message];

        return <RowLabel>{said.filter((part) => part !== '').join(' · ')}</RowLabel>;
    }

    return (
        <>
            <EventName name={event.event} />
            <RowLabel>{event.data.slice(0, LINE_CHARACTERS).replace(/\s+/gu, ' ')}</RowLabel>
        </>
    );
}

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

/** What the server sent weighs something; the end of a call is said by the app, and does not. */
function EventWeight({ ended, event }: { ended: boolean; event: HeardEvent }) {
    const language = useLanguage();

    if (ended) {
        return null;
    }

    return (
        <span className={COLUMN} data-part="event-weight">
            {formatBytes(eventBytesOf(event), language)}
        </span>
    );
}

function EventTime({ at }: { at: number | undefined }) {
    const language = useLanguage();

    if (at === undefined) {
        return null;
    }

    return (
        <time className={COLUMN} dateTime={new Date(at).toISOString()}>
            {formatArrival(at, language)}
        </time>
    );
}
