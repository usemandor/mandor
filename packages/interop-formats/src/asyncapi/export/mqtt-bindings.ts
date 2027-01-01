import { type InteropMqttPublish, isRecord } from '@mandor/interop-core';

import { MQTT_BESIDE } from '../document/mqtt-beside.js';

const BINDING_VERSION = '0.2.0';

type Written = Record<string, unknown>;

function said(entries: Written): Written {
    return Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== undefined));
}

/** The `mqtt` binding over the ones already there; none, and what was there stays. */
function withBinding(written: Written, binding: Written): Written {
    if (Object.keys(binding).length === 0) {
        return written;
    }

    const bindings = isRecord(written['bindings']) ? written['bindings'] : {};
    const mqtt = isRecord(bindings['mqtt']) ? bindings['mqtt'] : {};

    return {
        ...written,
        bindings: {
            ...bindings,
            mqtt: { ...mqtt, ...binding, bindingVersion: BINDING_VERSION },
        },
    };
}

/** What an operation says of how it is published. */
export function mqttOperationOf(mqtt: InteropMqttPublish | undefined): Written {
    const { qos, retain, properties, isTopicless } = mqtt ?? {};
    const binding = said({ qos, retain, messageExpiryInterval: properties?.messageExpirySeconds });

    return withBinding(isTopicless === true ? { [MQTT_BESIDE]: { noTopic: true } } : {}, binding);
}

/** The message with what its MQTT 5 properties say of it. */
export function withMqttMessage(message: Written, mqtt: InteropMqttPublish | undefined): Written {
    const { contentType, responseTopic, correlationData, userProperties } = mqtt?.properties ?? {};
    const binding = said({
        contentType,
        responseTopic,
        // The binding takes a schema here: the value a publisher sends is its only one.
        correlationData:
            correlationData === undefined ? undefined : { type: 'string', const: correlationData },
    });
    const beside =
        userProperties === undefined ? {} : { [MQTT_BESIDE]: { userProperties: userProperties } };

    return withBinding({ ...message, ...beside }, binding);
}
