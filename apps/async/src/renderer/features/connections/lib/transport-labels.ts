import type { ConnectionTransport } from '@mandor/schema';

/** The message key each transport names itself with. */
export const TRANSPORT_LABELS: Record<
    ConnectionTransport,
    'transportGraphql' | 'transportSocketio' | 'transportSse' | 'transportWebsocket'
> = {
    graphql: 'transportGraphql',
    socketio: 'transportSocketio',
    sse: 'transportSse',
    websocket: 'transportWebsocket',
};
