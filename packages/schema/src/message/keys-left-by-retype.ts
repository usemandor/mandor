import { GRPC_MESSAGE_ITEM_KIND } from './grpc-message-item-kind.js';
import { MESSAGE_ITEM_KIND } from './message-item-kind.js';
import { MQTT_MESSAGE_ITEM_KIND } from './mqtt-message-item-kind.js';
import { SOCKETIO_MESSAGE_ITEM_KIND } from './socketio-message-item-kind.js';
import { STOMP_MESSAGE_ITEM_KIND } from './stomp-message-item-kind.js';

/** The keys each type of message says beyond what both say. */
const OWN_KEYS: Readonly<Record<string, readonly string[] | undefined>> = {
    [MESSAGE_ITEM_KIND]: ['channel'],
    [SOCKETIO_MESSAGE_ITEM_KIND]: ['event', 'expectAck'],
    [MQTT_MESSAGE_ITEM_KIND]: ['topic', 'qos', 'retain', 'properties'],
    [STOMP_MESSAGE_ITEM_KIND]: ['destination', 'receipt', 'headers'],
    [GRPC_MESSAGE_ITEM_KIND]: ['method'],
};

/**
 * The keys a message leaves behind when its type changes. None for any other change of kind: only
 * between two types of message is it known what stops meaning anything.
 */
export function keysLeftByRetype(from: string, to: string): readonly string[] {
    return from === to || OWN_KEYS[to] === undefined ? [] : (OWN_KEYS[from] ?? []);
}
