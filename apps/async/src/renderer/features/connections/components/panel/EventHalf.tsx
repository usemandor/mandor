import { useMessages } from '@mandor/i18n';
import type { Connection, ConnectionTransport } from '@mandor/schema';
import type { ComponentProps, ComponentType, KeyboardEvent } from 'react';

import { type ComposedKind, composedKindOf } from '../../../../composer/composed-kind.js';
import type { ComposerEvent } from '../../../../events/composer-events-store.js';
import { ConnectionStrip } from '../strip/ConnectionStrip.js';
import { ConnectionCrumbs } from './ConnectionCrumbs.js';
import { GrpcConnectionMethod } from './GrpcConnectionMethod.js';
import { NothingMounted } from './NothingMounted.js';
import { OperationHalf } from './OperationHalf.js';
import { WriteCallMessage } from './WriteCallMessage.js';

/** Which transports name the event they emit to: the name is a field of the trail only there. */
const NAMES_ITS_EVENT: Record<ConnectionTransport, boolean> = {
    graphql: false,
    grpc: false,
    mqtt: true,
    socketio: true,
    sse: false,
    stomp: true,
    websocket: false,
};

/** What the field of the trail is called, where there is one. */
const FIELD_LABELS: Readonly<Record<ConnectionTransport, 'destination' | 'eventName' | 'topic'>> = {
    graphql: 'eventName',
    grpc: 'eventName',
    mqtt: 'topic',
    socketio: 'eventName',
    sse: 'eventName',
    stomp: 'destination',
    websocket: 'eventName',
};

/** A broker message takes no address from its name: the empty field asks for one. */
const NAMELESS: Partial<Record<ConnectionTransport, 'destination' | 'topic'>> = {
    mqtt: 'topic',
    stomp: 'destination',
};

/** What a transport picks in the trail itself, beside the names of the message. */
const TRAIL_PICKS: Partial<Record<ConnectionTransport, ComponentType<{ connectionId: string }>>> = {
    grpc: GrpcConnectionMethod,
};

/** What a transport offers to write while nothing is mounted: the pick needs a message. */
const WRITE_OFFERS: Partial<Record<ConnectionTransport, ComponentType<{ connectionId: string }>>> =
    {
        grpc: WriteCallMessage,
    };

/** What the strip takes from here: everything but what the event itself answers. */
type StripProps = Omit<ComponentProps<typeof ConnectionStrip>, 'payloadType'>;

type EventHalfProps = StripProps & {
    connection: Connection;
    crumbs: readonly string[];
    /** What the collection calls the message: the event it is emitted as when it has no own. */
    eventName: string;
    onClose: () => void;
    onEventChange: (event: string) => void;
};

/** What each kind of connection shows in this half: what it has mounted, or what is missing. */
const HALVES: Readonly<Record<ComposedKind, ComponentType<EventHalfProps>>> = {
    message: MessageHalf,
    socketio: MessageHalf,
    mqtt: MessageHalf,
    stomp: MessageHalf,
    'grpc-message': MessageHalf,
    operation: ConnectionOperationHalf,
};

/** The half of what is mounted on a connection, decided by what its transport sends. */
export function EventHalf(props: EventHalfProps) {
    const kind = composedKindOf(props.connection.transport);

    if (kind === undefined) {
        return null;
    }

    const Half = HALVES[kind];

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
function MessageHalf({
    connection,
    crumbs,
    eventName,
    onClose,
    onEventChange,
    ...strip
}: EventHalfProps) {
    const { event } = strip;

    if (event === undefined) {
        return (
            <NothingMounted transport={connection.transport}>
                <WriteOffer connectionId={strip.connectionId} transport={connection.transport} />
            </NothingMounted>
        );
    }

    return (
        <EventOpen
            crumbs={crumbs}
            event={event}
            eventName={eventName}
            onClose={onClose}
            onEventChange={onEventChange}
            strip={strip}
        />
    );
}

type EventOpenProps = {
    crumbs: readonly string[];
    event: ComposerEvent;
    eventName: string;
    onClose: () => void;
    onEventChange: (event: string) => void;
    strip: StripProps;
};

/**
 * An event on the screen: the trail that names it, where the event it is emitted as is written
 * when the transport has events, and under it the strip with what it says. The field is empty
 * while the message has no event of its own, and shows the name it will go out as. The keys that
 * send are heard anywhere in the half, so a section the person is reading does not leave them
 * without a way to send.
 */
function EventOpen({ crumbs, event, eventName, onClose, onEventChange, strip }: EventOpenProps) {
    const messages = useMessages('connections');
    const asked = NAMELESS[strip.transport];

    function onKeyDown(keyEvent: KeyboardEvent<HTMLDivElement>): void {
        if (keyEvent.key !== 'Enter' || (!keyEvent.ctrlKey && !keyEvent.metaKey)) {
            return;
        }

        keyEvent.preventDefault();
        strip.onSend(event.payload);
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
                              label: messages(FIELD_LABELS[strip.transport]),
                              onValueChange: onEventChange,
                              placeholder: asked === undefined ? eventName : messages(asked),
                              value: event.event,
                          }
                        : undefined
                }
                onClose={onClose}
                parts={crumbs}
                transport={strip.transport}
            >
                <TrailPick connectionId={strip.connectionId} transport={strip.transport} />
            </ConnectionCrumbs>
            <ConnectionStrip {...strip} event={event} payloadType={event.payloadType} />
        </div>
    );
}

type TrailPickProps = { connectionId: string; transport: ConnectionTransport };

/** The pick of the transport in the trail; none for the one that names everything in writing. */
function TrailPick({ connectionId, transport }: TrailPickProps) {
    const Pick = TRAIL_PICKS[transport];

    if (Pick === undefined) {
        return null;
    }

    return <Pick connectionId={connectionId} />;
}

/** The offer of the transport to write by hand; none for one that only takes from the side. */
function WriteOffer({ connectionId, transport }: TrailPickProps) {
    const Offer = WRITE_OFFERS[transport];

    if (Offer === undefined) {
        return null;
    }

    return <Offer connectionId={connectionId} />;
}
