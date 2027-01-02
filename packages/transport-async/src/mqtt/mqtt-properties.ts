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

/** The parser's pairs only where nobody read the wire. */
function asTravelled(
    held: NonNullable<WireProperties['userProperties']>,
    travelled: readonly (readonly [string, string])[] | undefined,
): readonly (readonly [string, string])[] {
    return travelled ?? pairsOf(held);
}

/** The pairs in the order a publish carries them: the library writes them together by name. */
export function togetherByName(
    pairs: readonly (readonly [string, string])[],
): (readonly [string, string])[] {
    return pairsOf(wireUserProperties(pairs));
}

/**
 * The properties a received message carried, or nothing when it carried none. `travelled` are
 * its user properties as they were on the wire, which the parser's own no longer say.
 */
export function messagePropertiesOf(
    wire: WireProperties | undefined,
    travelled?: readonly (readonly [string, string])[],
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
        ...(userProperties === undefined
            ? {}
            : { userProperties: asTravelled(userProperties, travelled) }),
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
