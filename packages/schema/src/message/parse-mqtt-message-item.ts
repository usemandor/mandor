import type { CollectionItem } from '../collection/collection-item.js';
import { parseWith } from '../format/parse-with.js';
import type { MqttMessageItem } from './mqtt-message-item.js';
import { mqttMessageItemSchema } from './mqtt-message-item-schema.js';

/** Reads the MQTT message inside one item of the collection. */
export function parseMqttMessageItem(item: CollectionItem): MqttMessageItem {
    return parseWith(mqttMessageItemSchema, { ...item.body, name: item.name });
}
