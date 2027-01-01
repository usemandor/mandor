import type { IPublishPacket } from 'mqtt';

import type { MessageProperties } from '../client/message-delivery.js';

type WireProperties = NonNullable<IPublishPacket['properties']>;

function wireUserProperties(
    pairs: readonly (readonly [string, string])[],
): NonNullable<WireProperties['userProperties']> {
    const held = new Map<string, string[]>();

    for (const [name, value] of pairs) {
        held.set(name, [...(held.get(name) ?? []), value]);
    }

    return Object.fromEntries(held);
}

/** The properties of a publish as the library writes them; only what was set. */
export function wireProperties(properties: MessageProperties): WireProperties {
    const {
        contentType,
        responseTopic,
        correlationData,
        userProperties,
        messageExpirySeconds,
        utf8,
    } = properties;

    return {
        ...(contentType === undefined ? {} : { contentType }),
        ...(responseTopic === undefined ? {} : { responseTopic }),
        ...(correlationData === undefined ? {} : { correlationData: Buffer.from(correlationData) }),
        ...(userProperties === undefined || userProperties.length === 0
            ? {}
            : { userProperties: wireUserProperties(userProperties) }),
        ...(messageExpirySeconds === undefined
            ? {}
            : { messageExpiryInterval: messageExpirySeconds }),
        ...(utf8 === undefined ? {} : { payloadFormatIndicator: utf8 }),
    };
}

function pairsOf(
    held: NonNullable<WireProperties['userProperties']>,
): (readonly [string, string])[] {
    return Object.entries(held).flatMap(([name, values]) =>
        [values].flat().map((value) => [name, value] as const),
    );
}

/** The properties a received message carried, or nothing when it carried none. */
export function messagePropertiesOf(
    wire: WireProperties | undefined,
): MessageProperties | undefined {
    const {
        contentType,
        responseTopic,
        correlationData,
        userProperties,
        messageExpiryInterval,
        payloadFormatIndicator,
        subscriptionIdentifier,
    } = wire ?? {};
    const read: MessageProperties = {
        ...(contentType === undefined ? {} : { contentType }),
        ...(responseTopic === undefined ? {} : { responseTopic }),
        ...(correlationData === undefined ? {} : { correlationData }),
        ...(userProperties === undefined ? {} : { userProperties: pairsOf(userProperties) }),
        ...(messageExpiryInterval === undefined
            ? {}
            : { messageExpirySeconds: messageExpiryInterval }),
        ...(payloadFormatIndicator === undefined ? {} : { utf8: payloadFormatIndicator }),
        ...(subscriptionIdentifier === undefined
            ? {}
            : { subscriptionIds: [subscriptionIdentifier].flat() }),
    };

    return Object.keys(read).length === 0 ? undefined : read;
}
