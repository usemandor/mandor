import type { Packet } from 'mqtt-packet';
import { afterEach, describe, expect, it } from 'vitest';

import type { Subscription } from '../../src/client/subscriptions-channel.js';
import type { MqttClientOptions } from '../../src/mqtt/mqtt-client-options.js';
import type { MqttVersion } from '../../src/mqtt/mqtt-settings.js';
import {
    startBroker,
    type Behaviour,
    type Broker,
    type BrokerPeer,
} from '../support/mqtt-broker.js';
import { packetOf, watchMqtt, type MqttWatch } from '../support/mqtt-watch.js';
import { waitFor } from '../support/wait-for.js';

const VERSIONS: readonly MqttVersion[] = ['3.1.1', '5'];

const running: (Broker | MqttWatch['client'])[] = [];

async function connected(
    version: MqttVersion,
    behaviour?: Behaviour,
    options: MqttClientOptions = {},
): Promise<{ watch: MqttWatch; peer: () => BrokerPeer | undefined }> {
    const server = await startBroker(behaviour === undefined ? {} : { behaviour });
    const watch = watchMqtt(server.url, { ...options, mqtt: { version } });

    running.push(watch.client, server);
    watch.client.open();
    await watch.opened;

    return { watch, peer: () => server.peers[0] };
}

/** A CONNACK of MQTT 5 that announces what the broker takes. */
function announcing(properties: NonNullable<Extract<Packet, { cmd: 'connack' }>['properties']>) {
    const behaviour: Behaviour = (packet, peer) => {
        if (packet.cmd !== 'connect') {
            return undefined;
        }

        peer.send({ cmd: 'connack', sessionPresent: false, reasonCode: 0, properties });

        return true;
    };

    return behaviour;
}

/** Takes the SUBSCRIBE and UNSUBSCRIBE and leaves them without an answer. */
const holding: Behaviour = (packet) => packet.cmd === 'subscribe' || packet.cmd === 'unsubscribe';

afterEach(async () => {
    for (const each of running.splice(0)) {
        if ('dispose' in each) {
            each.dispose();
        } else {
            await each.close();
        }
    }
});

describe.each(VERSIONS)('subscribing with MQTT %s', (version) => {
    it('is subscribed only once the SUBACK grants a QoS', async () => {
        let grant = (): void => undefined;
        const { watch, peer } = await connected(version, (packet, from) => {
            if (packet.cmd !== 'subscribe') {
                return undefined;
            }

            grant = () => {
                from.send({ cmd: 'suback', messageId: packet.messageId ?? 0, granted: [1] });
            };

            return true;
        });
        let settled = false;
        const asked = watch.client.subscriptions.subscribe({
            destination: 'a/+/c',
            mqtt: { qos: 2 },
        });

        void asked.then(() => {
            settled = true;
        });

        const subscribe = await packetOf(peer, 'subscribe');

        expect(subscribe.subscriptions).toMatchObject([{ topic: 'a/+/c', qos: 2 }]);
        expect(settled).toBe(false);

        grant();

        await expect(asked).resolves.toEqual({ mqtt: { qos: 1 } });
    });

    it('asks for QoS 0 when none is named', async () => {
        const { watch, peer } = await connected(version);

        await watch.client.subscriptions.subscribe({ destination: '#' });

        const subscribe = await packetOf(peer, 'subscribe');

        expect(subscribe.subscriptions).toMatchObject([{ topic: '#', qos: 0 }]);
    });

    it('unsubscribes only once the broker says so', async () => {
        const { watch, peer } = await connected(version);

        await watch.client.subscriptions.unsubscribe('a/b');

        const unsubscribe = await packetOf(peer, 'unsubscribe');

        expect(unsubscribe.unsubscriptions).toEqual(['a/b']);
    });

    it('says the refusal of the broker with its code', async () => {
        const { watch } = await connected(version, (packet, from) => {
            if (packet.cmd !== 'subscribe') {
                return undefined;
            }

            from.send({ cmd: 'suback', messageId: packet.messageId ?? 0, granted: [128] });

            return true;
        });

        await expect(
            watch.client.subscriptions.subscribe({ destination: 'secret/#' }),
        ).rejects.toMatchObject({ reason: 'refused', code: 128, message: 'Unspecified error' });
    });

    it('says the line went before the answer', async () => {
        const { watch, peer } = await connected(version, holding);
        const subscribed = watch.client.subscriptions.subscribe({ destination: 'a' });
        const unsubscribed = watch.client.subscriptions.unsubscribe('b');
        const said = Promise.all([
            expect(subscribed).rejects.toMatchObject({ reason: 'connection-lost' }),
            expect(unsubscribed).rejects.toMatchObject({ reason: 'connection-lost' }),
        ]);

        await packetOf(peer, 'unsubscribe');
        peer()?.cut();

        await said;
    });

    it('stops waiting for a broker that does not answer', async () => {
        const { watch } = await connected(version, holding, { answerTimeoutMs: 100 });

        await expect(
            watch.client.subscriptions.subscribe({ destination: 'a' }),
        ).rejects.toMatchObject({ reason: 'timeout' });
        await expect(watch.client.subscriptions.unsubscribe('a')).rejects.toMatchObject({
            reason: 'timeout',
        });
    });

    it('sends nothing on a connection that is not open', async () => {
        const { watch, peer } = await connected(version);

        watch.client.close();

        await expect(
            watch.client.subscriptions.subscribe({ destination: 'a' }),
        ).rejects.toMatchObject({ reason: 'connection-lost' });
        await watch.closed;
        expect(peer()?.received.map(({ cmd }) => cmd)).toEqual(['connect', 'disconnect']);
    });

    it.each(['', 'a/#/b', 'a#', 'a/b+', 'a\0', 'x'.repeat(65_536)])(
        'turns down the filter %j before sending it',
        async (destination) => {
            const { watch, peer } = await connected(version);

            await expect(
                watch.client.subscriptions.subscribe({ destination }),
            ).rejects.toMatchObject({ reason: 'invalid' });
            await expect(watch.client.subscriptions.unsubscribe(destination)).rejects.toMatchObject(
                { reason: 'invalid' },
            );
            await watch.client.subscriptions.subscribe({ destination: 'marker' });
            expect(await packetOf(peer, 'subscribe')).toMatchObject({
                subscriptions: [{ topic: 'marker' }],
            });
        },
    );
});

describe('the subscription options of MQTT 5', () => {
    it('sends No Local, Retain As Published, Retain Handling and the identifier', async () => {
        const { watch, peer } = await connected('5');

        await watch.client.subscriptions.subscribe({
            destination: 'a',
            mqtt: {
                qos: 1,
                noLocal: true,
                retainAsPublished: true,
                retainHandling: 2,
                identifier: 7,
            },
        });

        expect(await packetOf(peer, 'subscribe')).toMatchObject({
            subscriptions: [{ topic: 'a', qos: 1, nl: true, rap: true, rh: 2 }],
            properties: { subscriptionIdentifier: 7 },
        });
    });

    it('says the reason string of the refusal', async () => {
        const { watch } = await connected('5', (packet, from) => {
            if (packet.cmd !== 'subscribe') {
                return undefined;
            }

            from.send({
                cmd: 'suback',
                messageId: packet.messageId ?? 0,
                granted: [135],
                properties: { reasonString: 'not yours' },
            });

            return true;
        });

        await expect(
            watch.client.subscriptions.subscribe({ destination: 'a' }),
        ).rejects.toMatchObject({
            reason: 'refused',
            code: 135,
            message: 'Not authorized: not yours',
        });
    });

    it('says the refusal of an unsubscribe', async () => {
        const { watch } = await connected('5', (packet, from) => {
            if (packet.cmd !== 'unsubscribe') {
                return undefined;
            }

            from.send({ cmd: 'unsuback', messageId: packet.messageId ?? 0, granted: [143] });

            return true;
        });

        await expect(watch.client.subscriptions.unsubscribe('a')).rejects.toMatchObject({
            reason: 'refused',
            code: 143,
        });
    });

    it.each<[string, Subscription]>([
        ['an identifier of zero', { destination: 'a', mqtt: { identifier: 0 } }],
        ['an identifier with decimals', { destination: 'a', mqtt: { identifier: 1.5 } }],
        ['an identifier past the top', { destination: 'a', mqtt: { identifier: 268_435_456 } }],
        ['No Local on a shared filter', { destination: '$share/g/a', mqtt: { noLocal: true } }],
    ])('turns down %s', async (_, subscription) => {
        const { watch } = await connected('5');

        await expect(watch.client.subscriptions.subscribe(subscription)).rejects.toMatchObject({
            reason: 'invalid',
        });
    });

    it.each<[string, Parameters<typeof announcing>[0], Subscription]>([
        ['wildcards', { wildcardSubscriptionAvailable: false }, { destination: 'a/#' }],
        ['shared filters', { sharedSubscriptionAvailable: false }, { destination: '$share/g/a' }],
        [
            'identifiers',
            { subscriptionIdentifiersAvailable: false },
            { destination: 'a', mqtt: { identifier: 3 } },
        ],
        ['a packet that large', { maximumPacketSize: 20 }, { destination: 'a'.repeat(40) }],
    ])('asks for no %s of a broker that says it takes none', async (_, properties, asked) => {
        const { watch, peer } = await connected('5', announcing(properties));

        await expect(watch.client.subscriptions.subscribe(asked)).rejects.toMatchObject({
            reason: 'unsupported',
        });
        await watch.client.subscriptions.subscribe({ destination: 'b' });
        expect(await packetOf(peer, 'subscribe')).toMatchObject({
            subscriptions: [{ topic: 'b' }],
        });
    });

    it('measures the unsubscribe against the largest packet of the broker too', async () => {
        const { watch, peer } = await connected('5', announcing({ maximumPacketSize: 20 }));

        await expect(watch.client.subscriptions.unsubscribe('a'.repeat(40))).rejects.toMatchObject({
            reason: 'unsupported',
        });
        await watch.client.subscriptions.unsubscribe('b');
        await waitFor(() => {
            expect(peer()?.received.filter(({ cmd }) => cmd === 'unsubscribe')).toHaveLength(1);
        });
    });
});

describe('the subscription options of MQTT 3.1.1', () => {
    it.each([
        { noLocal: true },
        { retainAsPublished: true },
        { retainHandling: 1 as const },
        { identifier: 2 },
    ])('refuses %j, which only MQTT 5 has', async (mqtt) => {
        const { watch } = await connected('3.1.1');

        await expect(
            watch.client.subscriptions.subscribe({ destination: 'a', mqtt }),
        ).rejects.toMatchObject({ reason: 'unsupported' });
    });
});
