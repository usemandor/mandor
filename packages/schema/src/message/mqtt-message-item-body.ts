import { messageFieldsBody } from './message-fields-body.js';
import type { MqttMessageItem } from './mqtt-message-item.js';

/** The keys an MQTT message writes beside the envelope of the collection. */
export function mqttMessageItemBody(message: MqttMessageItem): Record<string, unknown> {
    const { topic, qos, retain, properties } = message;

    return {
        topic: topic?.trim() === '' ? undefined : topic,
        qos: qos === 0 ? undefined : qos,
        retain: retain === true ? true : undefined,
        properties,
        ...messageFieldsBody(message),
    };
}
