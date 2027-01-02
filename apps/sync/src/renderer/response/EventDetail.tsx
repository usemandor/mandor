import { useMemo } from 'react';

import { CallEndingText } from './CallEndingText.js';
import { EventBand } from './EventBand.js';
import { EventReader } from './EventReader.js';
import { callEndingOf } from './lib/call-ending.js';
import type { EventSource } from './lib/event-source.js';
import type { HeardEvent } from './lib/heard-events.js';

type EventDetailProps = {
    event: HeardEvent;
    onClose: () => void;
    source: EventSource;
};

/**
 * One event read whole: which one it is over it, and under it what it carries. The end of a call
 * the server refused is said in words, with whatever the server added to it in the reader.
 */
export function EventDetail({ event, onClose, source }: EventDetailProps) {
    const ending = useMemo(() => callEndingOf(event, source), [event, source]);

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="event-detail">
            <EventBand
                ended={ending !== undefined}
                event={event}
                onClose={onClose}
                source={source}
            />
            <EventContent ending={ending} event={event} />
        </div>
    );
}

type EventContentProps = {
    ending: ReturnType<typeof callEndingOf>;
    event: HeardEvent;
};

function EventContent({ ending, event }: EventContentProps) {
    const added = useMemo(
        () =>
            ending === undefined || ending.details.length === 0
                ? undefined
                : { ...event, data: JSON.stringify(ending.details) },
        [ending, event],
    );

    if (ending === undefined) {
        return <EventReader event={event} />;
    }

    return (
        <>
            <CallEndingText ending={ending} />
            <AddedDetails event={added} />
        </>
    );
}

function AddedDetails({ event }: { event: HeardEvent | undefined }) {
    if (event === undefined) {
        return null;
    }

    return <EventReader event={event} />;
}
