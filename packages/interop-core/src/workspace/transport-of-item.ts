import {
    type CollectionItem,
    type ConnectionTransport,
    GRPC_MESSAGE_ITEM_KIND,
    MESSAGE_ITEM_KIND,
    MQTT_MESSAGE_ITEM_KIND,
    SOCKETIO_MESSAGE_ITEM_KIND,
    STOMP_MESSAGE_ITEM_KIND,
} from '@mandor/schema';

const SENT_BY: ReadonlyMap<string, ConnectionTransport> = new Map([
    [MESSAGE_ITEM_KIND, 'websocket'],
    [MQTT_MESSAGE_ITEM_KIND, 'mqtt'],
    [SOCKETIO_MESSAGE_ITEM_KIND, 'socketio'],
    [STOMP_MESSAGE_ITEM_KIND, 'stomp'],
    [GRPC_MESSAGE_ITEM_KIND, 'grpc'],
]);

/** The transport that sends a message, by its kind; an item that is no message has none. */
export function transportOfItem({ kind }: CollectionItem): ConnectionTransport | undefined {
    return SENT_BY.get(kind);
}
