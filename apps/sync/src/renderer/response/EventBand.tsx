import { formatBytes, useLanguage, useMessages } from '@mandor/i18n';
import { IconButton, Tooltip } from '@mandor/ui';

import { EventMark } from './EventMark.js';
import type { EventSource } from './lib/event-source.js';
import { eventBytesOf } from './lib/event-weight.js';
import { formatArrivalMillis } from './lib/format-arrival.js';
import { formatPreciseDuration } from './lib/format-response.js';
import type { HeardEvent } from './lib/heard-events.js';

/** What one part of the answer is called, by who wrote it. */
const TITLE_OF = {
    call: 'messageNumber',
    stream: 'eventNumber',
} as const satisfies Record<EventSource, string>;

type EventBandProps = {
    /** Whether it is the end of a refused call: said by the app, it has no number nor weight. */
    ended: boolean;
    event: HeardEvent;
    onClose: () => void;
    source: EventSource;
};

/**
 * The band over an open event, as the one over an entry of the activity: its mark, which one of
 * the answer it is and the name it was given, then what its line had no room for, and last the
 * way out.
 */
export function EventBand({ ended, event, onClose, source }: EventBandProps) {
    const labels = useMessages('requests');
    const title = ended ? labels('callEnded') : labels(TITLE_OF[source], { number: event.seq });

    return (
        <div
            className="flex h-section shrink-0 items-center gap-gap-tight px-pad-panel"
            data-part="event-band"
        >
            {/* band-policy: one-line — the figures that do not fit wrap out of sight, never cut. */}
            <div
                className="me-auto flex h-row min-w-0 flex-wrap items-center gap-x-gap-tight overflow-hidden text-xs tabular-nums"
                data-part="event-facts"
            >
                {/* band-policy: one-line — as high as the row, so the next line stays out of sight. */}
                <span className="me-gap-tight flex h-row min-w-0 items-center gap-gap-control">
                    <EventMark ended={ended} />
                    <span className="shrink-0 font-semibold text-text-primary">{title}</span>
                    <BandName name={ended ? undefined : event.event} />
                </span>
                <BandFigures event={event} weighed={!ended} />
            </div>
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

/** What it weighs, when it came, the id it was given and how long after the one before it. */
function BandFigures({ event, weighed }: { event: HeardEvent; weighed: boolean }) {
    const language = useLanguage();
    const { at, eventId, sinceMs } = event;
    const figures = [
        ...(weighed ? [formatBytes(eventBytesOf(event), language)] : []),
        ...(at === undefined ? [] : [formatArrivalMillis(at, language)]),
        ...(eventId === undefined ? [] : [`id ${eventId}`]),
    ];

    return (
        <>
            {figures.map((figure, position) => (
                <span className="shrink-0 text-text-secondary" key={figure}>
                    {position === 0 ? figure : ` · ${figure}`}
                </span>
            ))}
            <BandSince sinceMs={sinceMs} />
        </>
    );
}

/** How long after the one before it an event came, which is what tells a slow server from a steady one. */
function BandSince({ sinceMs }: Pick<HeardEvent, 'sinceMs'>) {
    const labels = useMessages('requests');
    const language = useLanguage();

    if (sinceMs === undefined) {
        return null;
    }

    const time = formatPreciseDuration(sinceMs, language);

    return (
        <Tooltip content={labels('eventSince', { time })}>
            <span className="shrink-0 text-text-secondary" data-part="event-since">
                {` · +${time}`}
            </span>
        </Tooltip>
    );
}
