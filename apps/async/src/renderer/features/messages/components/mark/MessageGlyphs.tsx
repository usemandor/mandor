import {
    type IconComponent,
    TransportMqttIcon,
    TransportSocketioIcon,
    TransportWebsocketIcon,
} from '@mandor/icons';
import type { ComponentProps } from 'react';

/** The mark of the connection a WebSocket message goes through, in the colour of its brand. */
export function WebSocketGlyph(appearance: ComponentProps<IconComponent>) {
    return (
        <span className="inline-flex shrink-0" data-part="message-glyph" data-transport="websocket">
            <TransportWebsocketIcon {...appearance} />
        </span>
    );
}

/** The same for a Socket.IO message. */
export function SocketIoGlyph(appearance: ComponentProps<IconComponent>) {
    return (
        <span className="inline-flex shrink-0" data-part="message-glyph" data-transport="socketio">
            <TransportSocketioIcon {...appearance} />
        </span>
    );
}

/** The same for an MQTT message. */
export function MqttGlyph(appearance: ComponentProps<IconComponent>) {
    return (
        <span className="inline-flex shrink-0" data-part="message-glyph" data-transport="mqtt">
            <TransportMqttIcon {...appearance} />
        </span>
    );
}
