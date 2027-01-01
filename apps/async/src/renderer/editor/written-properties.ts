import { type MqttMessageProperties, mqttMessagePropertiesSchema } from '@mandor/schema';

function saysSomething([, value]: [string, unknown]): boolean {
    return value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0);
}

/** What says nothing leaves the message, and with it the whole record. */
export function writtenProperties(
    properties: MqttMessageProperties,
): MqttMessageProperties | undefined {
    const said = Object.entries(properties).filter(saysSomething);

    return said.length === 0
        ? undefined
        : mqttMessagePropertiesSchema.parse(Object.fromEntries(said));
}
