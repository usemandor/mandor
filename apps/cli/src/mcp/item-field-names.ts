import {
    GRAPHQL_REQUEST_ITEM_KIND,
    graphqlRequestItemSchema,
    GRPC_MESSAGE_ITEM_KIND,
    grpcMessageItemSchema,
    GRPC_REQUEST_ITEM_KIND,
    grpcRequestItemSchema,
    MESSAGE_ITEM_KIND,
    messageItemSchema,
    MQTT_MESSAGE_ITEM_KIND,
    mqttMessageItemSchema,
    OPERATION_ITEM_KIND,
    operationItemSchema,
    REQUEST_ITEM_KIND,
    requestItemSchema,
    SOCKETIO_MESSAGE_ITEM_KIND,
    socketIoMessageItemSchema,
    STOMP_MESSAGE_ITEM_KIND,
    stompMessageItemSchema,
} from '@mandor/schema';

/** What the schema of each kind of item names, by the kind its file says. */
const SHAPES: Partial<Record<string, object>> = {
    [REQUEST_ITEM_KIND]: requestItemSchema.in.shape,
    [GRAPHQL_REQUEST_ITEM_KIND]: graphqlRequestItemSchema.in.shape,
    [GRPC_REQUEST_ITEM_KIND]: grpcRequestItemSchema.in.shape,
    [MESSAGE_ITEM_KIND]: { ...messageItemSchema.shape, direction: true },
    [SOCKETIO_MESSAGE_ITEM_KIND]: { ...socketIoMessageItemSchema.shape, direction: true },
    [MQTT_MESSAGE_ITEM_KIND]: { ...mqttMessageItemSchema.shape, direction: true },
    [STOMP_MESSAGE_ITEM_KIND]: { ...stompMessageItemSchema.shape, direction: true },
    [GRPC_MESSAGE_ITEM_KIND]: grpcMessageItemSchema.shape,
    [OPERATION_ITEM_KIND]: operationItemSchema.shape,
};

/** The fields `get_item` may be asked for of an item of a kind, held or not. */
export function itemFieldNames(kind: string): string[] {
    return ['kind', 'tags', 'origin', ...Object.keys(SHAPES[kind] ?? {})];
}
