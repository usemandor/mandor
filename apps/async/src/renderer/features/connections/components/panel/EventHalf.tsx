import { useMessages } from '@mandor/i18n';
import type { Connection, ConnectionTransport } from '@mandor/schema';
import { useState, type ComponentProps, type ComponentType, type KeyboardEvent } from 'react';

import { type ComposedKind, composedKindOf } from '../../../../composer/composed-kind.js';
import type { ComposerEvent } from '../../../../events/composer-events-store.js';
import { ConnectionStrip } from '../strip/ConnectionStrip.js';
import { ConnectionCrumbs } from './ConnectionCrumbs.js';
import { NothingMounted } from './NothingMounted.js';
import { OperationHalf } from './OperationHalf.js';

/** Which transports name the event they emit to: the name is a field of the trail only there. */
const NAMES_ITS_EVENT: Record<ConnectionTransport, boolean> = {
    graphql: false,
    socketio: true,
    websocket: false,
};

type EventHalfProps = Omit<ComponentProps<typeof ConnectionStrip>, 'payloadType'> & {
    connection: Connection;
    crumbs: readonly string[];
    onClose: () => void;
};

/** What each kind of connection shows in this half: what it has mounted, or what is missing. */
const HALVES: Readonly<Record<ComposedKind, ComponentType<EventHalfProps>>> = {
    message: MessageHalf,
    operation: ConnectionOperationHalf,
};

/** The half of what is mounted on a connection, decided by what its transport sends. */
export function EventHalf(props: EventHalfProps) {
    const Half = HALVES[composedKindOf(props.connection.transport)];

    return <Half {...props} />;
}

function ConnectionOperationHalf({ connection, environment, onVariablesChange }: EventHalfProps) {
    return (
        <OperationHalf
            connection={connection}
            environment={environment}
            onVariablesChange={onVariablesChange}
        />
    );
}

/** The message the connection holds, under the trail that names it, or what shows in its place. */
function MessageHalf({ connection, crumbs, onClose, ...strip }: EventHalfProps) {
    const { event } = strip;

    if (event === undefined) {
        return <NothingMounted transport={connection.transport} />;
    }

    return <EventOpen crumbs={crumbs} event={event} onClose={onClose} strip={strip} />;
}

type EventOpenProps = {
    crumbs: readonly string[];
    event: ComposerEvent;
    onClose: () => void;
    strip: Omit<ComponentProps<typeof ConnectionStrip>, 'payloadType'>;
};

/**
 * An event on the screen: the trail that names it, where the name it is emitted to is written when
 * the transport has one, and under it the strip with what it says. The name is a draft of this
 * half, since the trail writes it and the send reads it; a draft belongs to the event it was typed
 * for. The keys that send are heard anywhere in the half, so a section the person is reading does
 * not leave them without a way to send.
 */
function EventOpen({ crumbs, event, onClose, strip }: EventOpenProps) {
    const messages = useMessages('connections');
    /** What the field says; null keeps the name of the collection on screen. */
    const [draft, setDraft] = useState<{ resource: string; value: string } | null>(null);
    const eventName = draft?.resource === event.eventResource ? draft.value : strip.eventName;

    function onKeyDown(keyEvent: KeyboardEvent<HTMLDivElement>): void {
        if (keyEvent.key !== 'Enter' || (!keyEvent.ctrlKey && !keyEvent.metaKey)) {
            return;
        }

        keyEvent.preventDefault();
        strip.onSend(event.payload, eventName);
    }

    return (
        <div
            aria-label={messages('messageHalf')}
            className="flex h-full min-h-0 min-w-0 flex-col"
            data-part="connection-event"
            onKeyDown={onKeyDown}
            role="group"
        >
            <ConnectionCrumbs
                closeLabel={messages('closeMessage')}
                field={
                    NAMES_ITS_EVENT[strip.transport]
                        ? {
                              label: messages('eventName'),
                              onValueChange: (value) => {
                                  setDraft({ resource: event.eventResource, value });
                              },
                              value: eventName,
                          }
                        : undefined
                }
                onClose={onClose}
                parts={crumbs}
                transport={strip.transport}
            />
            <ConnectionStrip
                {...strip}
                event={event}
                eventName={eventName}
                payloadType={event.payloadType}
            />
        </div>
    );
}
