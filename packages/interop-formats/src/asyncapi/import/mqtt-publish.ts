import {
    type InteropMessage,
    type InteropMqttPublish,
    type InteropOperation,
    isRecord,
    recordAt,
} from '@mandor/interop-core';
import { mqttMessageItemSchema, mqttMessagePropertiesSchema } from '@mandor/schema';
import { z } from 'zod';

import { MQTT_BESIDE } from '../document/mqtt-beside.js';

type Written = Record<string, unknown> | undefined;

const { qos, retain } = mqttMessageItemSchema.shape;
const { shape } = mqttMessagePropertiesSchema;

// What another program wrote is nobody's to answer for: a value that does not read is not said.
const OPERATION_BINDING = z.object({
    qos: qos.catch(undefined),
    retain: retain.catch(undefined),
    messageExpiryInterval: shape.messageExpirySeconds.catch(undefined),
});

const MESSAGE_BINDING = z.object({
    contentType: shape.contentType.catch(undefined),
    responseTopic: shape.responseTopic.catch(undefined),
});

/** The keys of the message binding an item holds as its own; the rest rides along as it came. */
const CLAIMED = new Set(['contentType', 'responseTopic', 'correlationData', 'bindingVersion']);

function bindingOf(written: Written): Record<string, unknown> {
    return recordAt(recordAt(written ?? {}, 'bindings'), 'mqtt');
}

/** The one value the schema of the correlation data says, in the order a sample reads it. */
function correlationDataOf(schema: unknown): string | undefined {
    const { const: fixed, default: preset, examples } = isRecord(schema) ? schema : {};
    const first: unknown = Array.isArray(examples) ? examples[0] : undefined;

    return [fixed, preset, first].find((value) => typeof value === 'string');
}

function said<Entries extends object>(entries: Entries): Partial<Entries> {
    const held = Object.entries(entries).filter(([, value]) => value !== undefined);

    return Object.fromEntries(held) as Partial<Entries>;
}

function propertiesOf(operation: Written, message: Written): InteropMqttPublish['properties'] {
    const binding = bindingOf(message);
    const { messageExpiryInterval } = OPERATION_BINDING.parse(bindingOf(operation));
    const { userProperties } = recordAt(message ?? {}, MQTT_BESIDE);
    const properties = said({
        ...MESSAGE_BINDING.parse(binding),
        correlationData: correlationDataOf(binding['correlationData']),
        messageExpirySeconds: messageExpiryInterval,
        userProperties: shape.userProperties.catch(undefined).parse(userProperties),
    });

    return Object.keys(properties).length === 0 ? undefined : properties;
}

/** How the operation publishes its message, as the bindings and what is beside them say it. */
export function mqttPublishRead(
    operation: Written,
    message: Written,
): Pick<InteropOperation, 'mqtt'> {
    const binding = OPERATION_BINDING.parse(bindingOf(operation));
    const mqtt = said({
        qos: binding.qos,
        retain: binding.retain,
        properties: propertiesOf(operation, message),
        isTopicless: recordAt(operation ?? {}, MQTT_BESIDE)['noTopic'] === true ? true : undefined,
    });

    return Object.keys(mqtt).length === 0 ? {} : { mqtt };
}

/** The message without what its publish now holds, so no item says it twice. */
export function withoutMqttRead(message: InteropMessage): InteropMessage {
    const { bindings, ...rest } = message.extras;
    const extras = Object.fromEntries(Object.entries(rest).filter(([key]) => key !== MQTT_BESIDE));

    if (!isRecord(bindings)) {
        return {
            ...message,
            extras: { ...extras, ...(bindings === undefined ? {} : { bindings }) },
        };
    }

    const { mqtt, ...others } = bindings;
    const unclaimed = Object.entries(isRecord(mqtt) ? mqtt : {}).filter(
        ([key]) => !CLAIMED.has(key),
    );
    const left = {
        ...others,
        ...(unclaimed.length === 0 ? {} : { mqtt: Object.fromEntries(unclaimed) }),
    };

    return {
        ...message,
        extras: { ...extras, ...(Object.keys(left).length === 0 ? {} : { bindings: left }) },
    };
}
