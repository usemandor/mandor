import type { ConnectionTransport } from '@mandor/schema';
import type { IconName } from '@mandor/ui';

/** The glyph of each transport by name, for what draws its own icons. */
export const TRANSPORT_ICONS: Readonly<Record<ConnectionTransport, IconName>> = {
    graphql: 'graphql',
    grpc: 'transport-grpc',
    mqtt: 'transport-mqtt',
    socketio: 'transport-socketio',
    sse: 'transport-sse',
    stomp: 'transport-stomp',
    websocket: 'transport-websocket',
};
