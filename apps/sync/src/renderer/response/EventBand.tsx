import { formatBytes, useLanguage, useMessages } from '@mandor/i18n';
import { ArrowInboundIcon } from '@mandor/icons';
import { ActivityMark, IconButton, Tooltip } from '@mandor/ui';

import { formatArrivalMillis } from './lib/format-arrival.js';
import type { HeardEvent } from './lib/heard-events.js';

type EventBandProps = {
    /** What the event weighs. */
    bytes: number;
    event: HeardEvent;
    onClose: () => void;
};

/**
 * The band over an open event, as the one over an entry of the activity: the mark and the words
 * of its line, then what the line had no room for, and last the way out.
 */
export function EventBand({ bytes, event, onClose }: EventBandProps) {
    const labels = useMessages('requests');
    const language = useLanguage();
    const figures = [
        formatBytes(bytes, language),
        ...(event.at === undefined ? [] : [formatArrivalMillis(event.at, language)]),
        ...(event.eventId === undefined ? [] : [`id ${event.eventId}`]),
    ];

    return (
        <div
            className="flex h-section shrink-0 items-center gap-gap-tight px-pad-panel text-xs tabular-nums"
            data-part="event-band"
        >
            <ActivityMark label={labels('eventReceived')} tone="inbound">
                <ArrowInboundIcon />
            </ActivityMark>
            <span className="shrink-0 font-semibold text-text-primary">
                {labels('eventReceived')}
            </span>
            <BandName name={event.event} />
            <span className="me-auto min-w-0 truncate text-text-secondary" data-part="event-facts">
                {figures.join(' · ')}
            </span>
            <IconButton icon="close" label={labels('eventClose')} onClick={onClose} size="sm" />
        </div>
    );
}

/** The name the server gave the event; the whole of a long one on hover. */
function BandName({ name }: { name: string | undefined }) {
    if (name === undefined) {
        return null;
    }

    return (
        <Tooltip content={name} whenCut>
            <span className="max-w-45 min-w-0 truncate text-text-secondary">{name}</span>
        </Tooltip>
    );
}
