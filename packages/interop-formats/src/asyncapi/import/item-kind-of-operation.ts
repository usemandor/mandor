import type { InteropOperation } from '@mandor/interop-core';
import {
    type ConnectionTransport,
    MESSAGE_ITEM_KIND,
    MQTT_MESSAGE_ITEM_KIND,
    SOCKETIO_MESSAGE_ITEM_KIND,
    STOMP_MESSAGE_ITEM_KIND,
} from '@mandor/schema';

export type SendableItemKind =
    | typeof MESSAGE_ITEM_KIND
    | typeof MQTT_MESSAGE_ITEM_KIND
    | typeof SOCKETIO_MESSAGE_ITEM_KIND
    | typeof STOMP_MESSAGE_ITEM_KIND;

/** The kind each transport sends, for those that send one of their own. */
const KIND_OF_TRANSPORT: Partial<Record<ConnectionTransport, SendableItemKind>> = {
    mqtt: MQTT_MESSAGE_ITEM_KIND,
    socketio: SOCKETIO_MESSAGE_ITEM_KIND,
    stomp: STOMP_MESSAGE_ITEM_KIND,
};

/** The kind of message an operation becomes: the one its transport sends, WebSocket if none says. */
export function itemKindOfOperation({
    transport = 'websocket',
}: Pick<InteropOperation, 'transport'>): SendableItemKind {
    return KIND_OF_TRANSPORT[transport] ?? MESSAGE_ITEM_KIND;
}
