import type { ConnectionTransport } from '@mandor/schema';

/** The message key each transport names itself with. */
export const TRANSPORT_LABELS: Record<
    ConnectionTransport,
    | 'transportGraphql'
    | 'transportGrpc'
    | 'transportMqtt'
    | 'transportSocketio'
    | 'transportSse'
    | 'transportStomp'
    | 'transportWebsocket'
> = {
    graphql: 'transportGraphql',
    grpc: 'transportGrpc',
    mqtt: 'transportMqtt',
    socketio: 'transportSocketio',
    sse: 'transportSse',
    stomp: 'transportStomp',
    websocket: 'transportWebsocket',
};
