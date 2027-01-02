import { parseWith } from '../format/parse-with.js';
import type { BinaryEncoding } from './binary-encoding.js';
import type { MessagePayloadType } from './message-payload-type.js';
import type { MqttMessageItem, MqttMessageProperties } from './mqtt-message-item.js';
import { mqttMessageItemSchema } from './mqtt-message-item-schema.js';

export type CreateMqttMessageItemInput = {
    name: string;
    topic?: string | undefined;
    qos?: 0 | 1 | 2 | undefined;
    retain?: boolean | undefined;
    properties?: MqttMessageProperties | undefined;
    payload?: string | undefined;
    description?: string | undefined;
    payloadType?: MessagePayloadType | undefined;
    binaryEncoding?: BinaryEncoding | undefined;
    schema?: string | undefined;
};

/** Makes an MQTT message with nothing but a name; the topic is what the person writes next. */
export function createMqttMessageItem(input: CreateMqttMessageItemInput): MqttMessageItem {
    return parseWith(mqttMessageItemSchema, input);
}
