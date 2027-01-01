import { generate, type IPublishPacket } from 'mqtt-packet';
import { describe, expect, it } from 'vitest';

import { publishSize, subscribeSize, unsubscribeSize } from '../../src/mqtt/mqtt-packet-size.js';
import { wireProperties } from '../../src/mqtt/mqtt-properties.js';

const PROPERTIES = {
    contentType: 'text/plain',
    responseTopic: 'replies/é',
    correlationData: new Uint8Array(200),
    userProperties: [
        ['a', '1'],
        ['a', '2'],
    ],
    messageExpirySeconds: 60,
    utf8: true,
} as const;

/** The bytes the writer of the protocol spends, which the limit of a server is measured in. */
describe('what a packet measures', () => {
    it.each([
        { version5: false, qos: 0, topic: 'a', size: 0, held: {} },
        { version5: false, qos: 1, topic: 'é/b', size: 200, held: {} },
        { version5: true, qos: 0, topic: 'a', size: 0, held: {} },
        { version5: true, qos: 2, topic: 'é/b', size: 20_000, held: PROPERTIES },
    ] as const)('measures a publish of $size bytes (MQTT 5: $version5)', (sent) => {
        const { version5, qos, topic, size, held } = sent;
        const packet: IPublishPacket = {
            cmd: 'publish',
            topic,
            payload: Buffer.alloc(size),
            qos,
            dup: false,
            retain: false,
            ...(qos > 0 ? { messageId: 1 } : {}),
            ...(version5 ? { properties: wireProperties(held) } : {}),
        };

        expect(publishSize({ topic, payloadBytes: size, qos, version5, properties: held })).toBe(
            generate(packet, { protocolVersion: version5 ? 5 : 4 }).length,
        );
    });

    it.each([
        [false, undefined],
        [true, undefined],
        [true, 268_000],
    ] as const)('measures a subscribe (MQTT 5: %s, identifier %s)', (version5, identifier) => {
        const properties = identifier === undefined ? {} : { subscriptionIdentifier: identifier };
        const packet = generate(
            {
                cmd: 'subscribe',
                messageId: 1,
                subscriptions: [{ topic: 'a/é/#', qos: 1 }],
                ...(version5 ? { properties } : {}),
            },
            { protocolVersion: version5 ? 5 : 4 },
        );

        expect(subscribeSize('a/é/#', version5, identifier)).toBe(packet.length);
    });

    it.each([false, true])('measures an unsubscribe (MQTT 5: %s)', (version5) => {
        const packet = generate(
            { cmd: 'unsubscribe', messageId: 1, unsubscriptions: ['a/é/#'] },
            { protocolVersion: version5 ? 5 : 4 },
        );

        expect(unsubscribeSize('a/é/#', version5)).toBe(packet.length);
    });
});
