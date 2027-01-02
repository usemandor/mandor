import { PassThrough } from 'node:stream';

import { MqttClient } from 'mqtt';
import { generate, type Packet } from 'mqtt-packet';
import { afterEach, describe, expect, it } from 'vitest';

import { packetGuard } from '../../src/mqtt/mqtt-packet-guard.js';
import { togetherByName, wireProperties } from '../../src/mqtt/mqtt-properties.js';
import { travelledPairsOf, userPropertyTap } from '../../src/mqtt/mqtt-user-properties.js';
import { CONNACK_5, publishBytes, userProperty } from '../support/mqtt-bytes.js';
import { closeAll, connected } from '../support/mqtt-publishing.js';
import { packetOf } from '../support/mqtt-watch.js';
import { waitFor } from '../support/wait-for.js';

/** Runs the bytes through the guard a byte at a time, and the packet through the library. */
function read(bytes: Buffer, cmd: Packet['cmd'] = 'publish') {
    const tap = userPropertyTap();
    const inspect = packetGuard(1_000_000, tap);
    const client = new MqttClient(() => new PassThrough(), { manualConnect: true });
    const packet = { cmd } as Packet;

    tap.follow(client);
    inspect(CONNACK_5);

    for (const byte of bytes) {
        inspect(Buffer.from([byte]));
    }

    client.emit('packetreceive', packet);

    return travelledPairsOf(packet);
}

describe('the user properties of a PUBLISH as they travelled', () => {
    it.each([0, 1] as const)('keeps their order and their empty values at QoS %d', (qos) => {
        const properties = [
            userProperty('b', ''),
            userProperty('a', '1'),
            userProperty('b', '2'),
            userProperty('', ''),
        ];

        expect(read(publishBytes(properties, qos))).toEqual([
            ['b', ''],
            ['a', '1'],
            ['b', '2'],
            ['', ''],
        ]);
    });

    it('steps over every other property a publish may carry', () => {
        const bytes = generate(
            {
                cmd: 'publish',
                topic: 't'.repeat(200),
                payload: 'x'.repeat(300),
                qos: 0,
                dup: false,
                retain: false,
                properties: {
                    payloadFormatIndicator: true,
                    messageExpiryInterval: 9,
                    contentType: 'text/plain',
                    responseTopic: 'r',
                    correlationData: Buffer.from([1, 2]),
                    subscriptionIdentifier: 200_000,
                    topicAlias: 3,
                    userProperties: { k: 'v' },
                },
            },
            { protocolVersion: 5 },
        );

        expect(read(bytes)).toEqual([['k', 'v']]);
    });

    it('says the order the sent record says', () => {
        const userProperties: [string, string][] = [
            ['x', ''],
            ['2', 'y'],
            ['x', 'z'],
        ];
        const bytes = generate(
            {
                cmd: 'publish',
                topic: 't',
                payload: '',
                qos: 0,
                dup: false,
                retain: false,
                properties: wireProperties({ userProperties }),
            },
            { protocolVersion: 5 },
        );

        expect(read(bytes)).toEqual(togetherByName(userProperties));
    });

    it.each([
        ['a property nobody knows', [[0x7f, 0, 0], userProperty('k', 'v')], []],
        ['a value longer than its block', [[0x26, 0, 1, 107, 0, 9]], [['k', '']]],
        ['a number that does not end', [[0x0b, 0x80]], []],
    ])('reads no further than %s', (_, properties, pairs) => {
        expect(read(publishBytes(properties, 0))).toEqual(pairs);
    });

    it('says nothing of a packet that is no publish, nor of one it never read', () => {
        expect(read(publishBytes([userProperty('k', 'v')], 0), 'pingresp')).toBeUndefined();
        expect(read(Buffer.alloc(0))).toBeUndefined();
    });
});

describe('a message received with MQTT 5', () => {
    afterEach(closeAll);

    it.each([0, 1, 2] as const)(
        'says the user properties as they travelled, at QoS %d',
        async (qos) => {
            const { watch, peer } = await connected('5');
            const pairs: [string, string][] = [
                ['b', ''],
                ['a', '1'],
                ['b', '2'],
            ];
            const properties = pairs.map(([name, value]) => userProperty(name, value));

            peer()?.write(publishBytes(properties, qos));

            // A QoS 2 message waits for the release of its sender.
            if (qos === 2) {
                await packetOf(peer, 'pubrec');
                peer()?.send({ cmd: 'pubrel', messageId: 9 });
            }

            await waitFor(() => {
                expect(watch.messages).toHaveLength(1);
            });

            expect(watch.messages[0]?.properties?.userProperties).toEqual(pairs);
        },
    );
});
