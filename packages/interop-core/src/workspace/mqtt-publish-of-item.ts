import { type CollectionItem, MQTT_MESSAGE_ITEM_KIND, mqttMessageItemSchema } from '@mandor/schema';

import type { InteropMqttPublish } from '../ir/interop-document.js';

/** The keys of the body of an MQTT message that say how it is published. */
export const MQTT_PUBLISH_KEYS = ['topic', 'qos', 'retain', 'properties'] as const;

const publishSchema = mqttMessageItemSchema.pick({
    topic: true,
    qos: true,
    retain: true,
    properties: true,
});

/**
 * How an MQTT message is published, for a document to say it; undefined for any other item. One
 * nobody gave a topic says so: its channel takes its name, which is no topic.
 */
export function mqttPublishOf({ kind, body }: CollectionItem): InteropMqttPublish | undefined {
    if (kind !== MQTT_MESSAGE_ITEM_KIND) {
        return undefined;
    }

    const { topic, ...publish } = publishSchema.catch({}).parse(body);

    return { ...publish, ...(topic === undefined ? { isTopicless: true } : {}) };
}
