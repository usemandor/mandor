import { afterEach, describe, expect, it } from 'vitest';

import type { AsyncClientSend } from '../../src/client/async-client.js';
import {
    announcing,
    asking,
    closeAll,
    connected,
    holding,
    publishesOf,
    type Connack,
} from '../support/mqtt-publishing.js';
import { packetOf } from '../support/mqtt-watch.js';
import { waitFor } from '../support/wait-for.js';

afterEach(closeAll);

describe('the properties of an MQTT 5 publish', () => {
    it('writes each one, a repeated user property included', async () => {
        const { watch, peer } = await connected('5');

        watch.client.send('{}', {
            event: 'a',
            delivery: {
                properties: {
                    contentType: 'application/json',
                    responseTopic: 'a/reply',
                    correlationData: new Uint8Array([7, 8]),
                    userProperties: [
                        ['k', '1'],
                        ['k', '2'],
                        ['j', '3'],
                    ],
                    messageExpirySeconds: 30,
                    utf8: true,
                },
            },
        });

        const { properties } = await packetOf(peer, 'publish');

        expect(properties).toMatchObject({
            contentType: 'application/json',
            responseTopic: 'a/reply',
            userProperties: { k: ['1', '2'], j: '3' },
            messageExpiryInterval: 30,
            payloadFormatIndicator: true,
        });
        expect([...(properties?.correlationData ?? [])]).toEqual([7, 8]);
    });

    it('writes none when none is set', async () => {
        const { watch, peer } = await connected('5');

        watch.client.send('x', { event: 'a', delivery: { properties: { userProperties: [] } } });

        expect((await packetOf(peer, 'publish')).properties).toBeUndefined();
    });

    it('writes none over MQTT 3.1.1', async () => {
        const { watch, peer } = await connected('3.1.1');

        watch.client.send('x', {
            event: 'a',
            delivery: { properties: { contentType: 'text/plain' } },
        });

        const publish = await packetOf(peer, 'publish');

        expect(publish.properties).toBeUndefined();
        expect(publish.payload.toString()).toBe('x');
    });
});

describe('the answer of an MQTT 5 broker to a publish', () => {
    it.each<[number, boolean]>([
        [16, false],
        [135, true],
        [151, true],
    ])('says the code %i of a PUBACK', async (reasonCode, refused) => {
        const { watch, peer } = await connected('5', { behaviour: holding });

        watch.client.send('x', asking(1));

        const { messageId = 0 } = await packetOf(peer, 'publish');

        peer()?.send({
            cmd: 'puback',
            messageId,
            reasonCode,
            properties: { reasonString: 'why' },
        });

        await waitFor(() => {
            expect(watch.messages).toHaveLength(1);
        });
        expect(watch.messages[0]).toMatchObject({
            replyTo: 'ack-1',
            reasonCode,
            reason: expect.stringMatching(/: why$/u) as string,
        });
        expect(watch.messages[0]?.refused === true).toBe(refused);
        expect(watch.client.state).toBe('open');
    });

    it('says a PUBREC that refuses', async () => {
        const { watch, peer } = await connected('5', { behaviour: holding });

        watch.client.send('x', asking(2));

        const { messageId = 0 } = await packetOf(peer, 'publish');

        peer()?.send({ cmd: 'pubrec', messageId, reasonCode: 135 });

        await waitFor(() => {
            expect(watch.messages).toMatchObject([
                { replyTo: 'ack-1', reasonCode: 135, reason: 'Not authorized', refused: true },
            ]);
        });
    });
});

describe('what an MQTT 5 broker says it does not take', () => {
    it.each<[string, Connack, AsyncClientSend]>([
        ['qos', { maximumQoS: 0 }, { event: 'a', delivery: { qos: 1 } }],
        ['retain', { retainAvailable: false }, { event: 'a', delivery: { retain: true } }],
        ['packet-size', { maximumPacketSize: 40 }, { event: 'a'.repeat(60) }],
    ])('refuses the send before it leaves: %s', async (reason, properties, send) => {
        const { watch, peer } = await connected('5', { behaviour: announcing(properties) });

        expect(() => {
            watch.client.send('x', send);
        }).toThrow(expect.objectContaining({ reason }));

        watch.client.send('marker', { event: 'm' });
        await waitFor(() => {
            expect(publishesOf(peer())).toEqual(['marker']);
        });
    });

    it('measures the packet to the byte', async () => {
        // Type and length (2), topic (2 + 1), no properties (1), and the payload.
        const { watch, peer } = await connected('5', {
            behaviour: announcing({ maximumPacketSize: 20 }),
        });

        expect(() => {
            watch.client.send('x'.repeat(15), { event: 'a' });
        }).toThrow(expect.objectContaining({ reason: 'packet-size' }));

        watch.client.send('x'.repeat(14), { event: 'a' });
        await waitFor(() => {
            expect(publishesOf(peer())).toEqual(['x'.repeat(14)]);
        });
    });

    it('holds no more unanswered messages than the broker takes', async () => {
        const { watch, peer } = await connected('5', {
            behaviour: announcing({ receiveMaximum: 1 }, holding),
        });

        watch.client.send('one', asking(1));

        expect(() => {
            watch.client.send('two', asking(2, 'ack-2'));
        }).toThrow(expect.objectContaining({ reason: 'receive-maximum' }));

        watch.client.send('free', { event: 'a' });

        const { messageId = 0 } = await packetOf(peer, 'publish');

        peer()?.send({ cmd: 'puback', messageId, reasonCode: 0 });
        await waitFor(() => {
            expect(watch.messages).toHaveLength(1);
        });
        watch.client.send('three', asking(1, 'ack-3'));

        await waitFor(() => {
            expect(publishesOf(peer())).toEqual(['one', 'free', 'three']);
        });
    });
});
