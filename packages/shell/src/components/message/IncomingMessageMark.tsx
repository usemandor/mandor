import { useMessages } from '@mandor/i18n';
import { ArrowInboundIcon } from '@mandor/icons';
import type { ConnectionTransport } from '@mandor/schema';
import { Tooltip } from '@mandor/ui';

/** What each transport is called: proper names, the same in every language. */
const TRANSPORT_NAMES: Record<ConnectionTransport, string> = {
    graphql: 'GraphQL',
    grpc: 'gRPC',
    mqtt: 'MQTT',
    socketio: 'Socket.IO',
    sse: 'Server-Sent Events',
    stomp: 'STOMP',
    websocket: 'WebSocket',
};

type IncomingMessageMarkProps = {
    transport: ConnectionTransport;
};

/**
 * What a saved message the server sends wears in place of the glyph of its transport: the arrow
 * the activity gives to what comes in, in its colour and with no ground of its own. It says in
 * words who sends it, and over which transport.
 */
export function IncomingMessageMark({ transport }: IncomingMessageMarkProps) {
    const messages = useMessages('shell');
    const words = messages('incomingMessage', { transport: TRANSPORT_NAMES[transport] });

    return (
        <Tooltip content={words}>
            <span
                aria-label={words}
                className="flex shrink-0 items-center text-text-iris"
                data-part="incoming-mark"
                role="img"
            >
                <ArrowInboundIcon size="md" />
            </span>
        </Tooltip>
    );
}
