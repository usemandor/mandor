import type { MessageProperties } from '../client/message-delivery.js';

const STRING_PREFIX = 2;

/** Bytes of the variable integer that spells `value`. */
function integerBytes(value: number): number {
    let bytes = 1;

    for (let rest = value; rest > 127; rest = Math.floor(rest / 128)) {
        bytes += 1;
    }

    return bytes;
}

function text(value: string): number {
    return STRING_PREFIX + Buffer.byteLength(value);
}

/** The whole packet: the type byte, the length and what it measures. */
function packetOf(remaining: number): number {
    return 1 + integerBytes(remaining) + remaining;
}

/** A property block: the length of what it holds, and that. */
function block(held: number): number {
    return integerBytes(held) + held;
}

/** One identifier byte before the value of each property that is there. */
function propertiesSize(properties: MessageProperties): number {
    const { contentType, responseTopic, correlationData, userProperties = [] } = properties;
    const strings = [contentType, responseTopic]
        .filter((value) => value !== undefined)
        .reduce((sum, value) => sum + 1 + text(value), 0);
    const pairs = userProperties.reduce(
        (sum, [name, value]) => sum + 1 + text(name) + text(value),
        0,
    );
    const binary =
        correlationData === undefined ? 0 : 1 + STRING_PREFIX + correlationData.byteLength;
    const expiry = properties.messageExpirySeconds === undefined ? 0 : 5;
    const format = properties.utf8 === undefined ? 0 : 2;

    return strings + pairs + binary + expiry + format;
}

type Publish = {
    topic: string;
    payloadBytes: number;
    qos: number;
    version5: boolean;
    properties: MessageProperties;
};

export function publishSize(publish: Publish): number {
    const { topic, payloadBytes, qos, version5, properties } = publish;
    const id = qos > 0 ? 2 : 0;
    const held = version5 ? block(propertiesSize(properties)) : 0;

    return packetOf(text(topic) + id + held + payloadBytes);
}

/** A SUBSCRIBE of one filter: its id, its properties, the filter and the byte of options. */
export function subscribeSize(
    filter: string,
    version5: boolean,
    identifier: number | undefined,
): number {
    const subscriptionId = identifier === undefined ? 0 : 1 + integerBytes(identifier);
    const held = version5 ? block(subscriptionId) : 0;

    return packetOf(2 + held + text(filter) + 1);
}

export function unsubscribeSize(filter: string, version5: boolean): number {
    return packetOf(2 + (version5 ? block(0) : 0) + text(filter));
}
