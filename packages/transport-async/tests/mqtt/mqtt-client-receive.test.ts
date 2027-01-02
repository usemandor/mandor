import { generate, type Packet } from 'mqtt-packet';
import { afterEach, describe, expect, it } from 'vitest';

import type { MqttClientOptions } from '../../src/mqtt/mqtt-client-options.js';
import type { MqttVersion } from '../../src/mqtt/mqtt-settings.js';
import {
    startBroker,
    type Behaviour,
    type BrokerOptions,
    type BrokerPeer,
} from '../support/mqtt-broker.js';
import { packetOf, watchMqtt, type MqttWatch } from '../support/mqtt-watch.js';
import { waitFor } from '../support/wait-for.js';

const VERSIONS: readonly MqttVersion[] = ['3.1.1', '5'];
const LEVELS = { '3.1.1': 4, '5': 5 } as const;

type Publish = Partial<Extract<Packet, { cmd: 'publish' }>>;

const closers: (() => unknown)[] = [];

async function connected(
    version: MqttVersion,
    server: BrokerOptions = {},
    options: MqttClientOptions = {},
): Promise<{ watch: MqttWatch; peer: () => BrokerPeer | undefined }> {
    const broker = await startBroker(server);
    const watch = watchMqtt(broker.url, { ...options, mqtt: { version } });

    closers.push(
        () => broker.close(),
        () => {
            watch.client.dispose();
        },
    );
    watch.client.open();
    await watch.opened;

    return { watch, peer: () => broker.peers[0] };
}

function message(publish: Publish): Packet {
    return {
        cmd: 'publish',
        topic: 't',
        payload: 'x',
        qos: 0,
        dup: false,
        retain: false,
        ...publish,
    };
}

/** A broker that keeps silent about the packets of one kind. */
function ignoring(cmd: Packet['cmd']): Behaviour {
    return (packet) => packet.cmd === cmd;
}

afterEach(async () => {
    for (const close of closers.splice(0).reverse()) {
        await close();
    }
});

describe.each(VERSIONS)('receiving with MQTT %s', (version) => {
    it('says the topic, the QoS and the flags of a message', async () => {
        const { watch, peer } = await connected(version);

        peer()?.send(message({ topic: 'a/b', payload: 'hola', retain: true }));
        peer()?.send(message({ qos: 1, messageId: 3, dup: true }));

        await waitFor(() => {
            expect(watch.messages).toEqual([
                { kind: 'text', data: 'hola', event: 'a/b', qos: 0, retain: true },
                { kind: 'text', data: 'x', event: 't', qos: 1, dup: true },
            ]);
        });
    });

    it('keeps as bytes what is not UTF-8 text', async () => {
        const { watch, peer } = await connected(version);

        peer()?.send(message({ payload: Buffer.from([0xff, 0, 1]) }));

        await waitFor(() => {
            expect(watch.messages).toHaveLength(1);
        });

        const [received] = watch.messages;

        expect(received?.kind).toBe('binary');
        expect([...(received?.data as Buffer)]).toEqual([0xff, 0, 1]);
    });

    it('acknowledges a QoS 1 message and completes a QoS 2 one', async () => {
        const { watch, peer } = await connected(version);

        peer()?.send(message({ qos: 1, messageId: 5 }));

        expect(await packetOf(peer, 'puback')).toMatchObject({ messageId: 5 });

        peer()?.send(message({ qos: 2, messageId: 6, payload: 'two' }));

        expect(await packetOf(peer, 'pubrec')).toMatchObject({ messageId: 6 });

        peer()?.send({ cmd: 'pubrel', messageId: 6 });

        expect(await packetOf(peer, 'pubcomp')).toMatchObject({ messageId: 6 });
        expect(watch.messages.map(({ data }) => data)).toEqual(['x', 'two']);
    });

    it('says a message kept by the broker only once the connection is open', async () => {
        const server = await startBroker({
            behaviour: (packet, from) => {
                if (packet.cmd !== 'connect') {
                    return undefined;
                }

                const protocolVersion = LEVELS[version];
                const accepted = { cmd: 'connack', sessionPresent: true, returnCode: 0 } as const;

                from.write(
                    Buffer.concat([
                        generate({ ...accepted, reasonCode: 0 }, { protocolVersion }),
                        generate(message({ payload: 'kept' }), { protocolVersion }),
                    ]),
                );

                return true;
            },
        });
        const watch = watchMqtt(server.url, {
            mqtt: { version, clientId: 'desk', cleanSession: false },
        });

        closers.push(() => server.close());
        watch.client.open();
        await waitFor(() => {
            expect(watch.messages.map(({ data }) => data)).toEqual(['kept']);
        });

        expect(watch.said).toEqual(['connecting', 'open', 'message']);
        watch.client.dispose();
    });

    it('closes when the broker cuts the line', async () => {
        const { watch, peer } = await connected(version);

        peer()?.cut();

        await expect(watch.closed).resolves.toEqual({ code: 1006, reason: '' });
        expect(watch.states).toEqual(['connecting', 'open', 'closed']);
        expect(watch.errors).toEqual([]);
    });

    // timing-policy: the keepalive is what is tested, and it only runs on the clock.
    it('keeps a line that is still bringing a packet, the ping unanswered', async () => {
        const server = await startBroker({ behaviour: ignoring('pingreq') });
        const watch = watchMqtt(server.url, { mqtt: { version, keepaliveSeconds: 1 } });
        const packet = generate(message({ payload: 'x'.repeat(50) }), {
            protocolVersion: LEVELS[version],
        });
        let at = packet.length - 40;

        closers.push(
            () => server.close(),
            () => {
                watch.client.dispose();
            },
        );
        watch.client.open();
        await watch.opened;
        server.peers[0]?.write(packet.subarray(0, at));

        // Two seconds of trickle: the beat of one second runs out at one and a half.
        const trickle = setInterval(() => {
            server.peers[0]?.write(packet.subarray(at, (at += 1)));

            if (at === packet.length) {
                clearInterval(trickle);
            }
        }, 50);

        await waitFor(() => {
            expect(watch.said).toContain('message');
        });

        expect(watch.errors).toEqual([]);
    });

    it('says a broker that stops answering the pings', async () => {
        const server = await startBroker({ behaviour: ignoring('pingreq') });
        const watch = watchMqtt(server.url, { mqtt: { version, keepaliveSeconds: 1 } });

        closers.push(() => server.close());
        watch.client.open();
        await watch.closed;

        expect(server.peers[0]?.received.map(({ cmd }) => cmd)).toContain('pingreq');
        expect(watch.errors).toMatchObject([{ name: 'KeepaliveExpiredError' }]);
        expect(watch.states).toEqual(['connecting', 'open', 'closed']);
    });
});

describe('the properties of an MQTT 5 message', () => {
    it('says each one it carried, a repeated user property included', async () => {
        const { watch, peer } = await connected('5');

        peer()?.send(
            message({
                properties: {
                    contentType: 'text/plain',
                    responseTopic: 'r',
                    correlationData: Buffer.from([9]),
                    userProperties: { k: ['1', '2'] },
                    messageExpiryInterval: 12,
                    payloadFormatIndicator: true,
                    subscriptionIdentifier: 4,
                },
            }),
        );

        await waitFor(() => {
            expect(watch.messages).toHaveLength(1);
        });
        expect(watch.messages[0]?.properties).toEqual({
            contentType: 'text/plain',
            responseTopic: 'r',
            correlationData: Buffer.from([9]),
            userProperties: [
                ['k', '1'],
                ['k', '2'],
            ],
            messageExpirySeconds: 12,
            utf8: true,
            subscriptionIds: [4],
        });
    });

    it('says why the broker hangs up', async () => {
        const { watch, peer } = await connected('5');

        peer()?.send({
            cmd: 'disconnect',
            reasonCode: 142,
            properties: { reasonString: 'someone else' },
        });

        await expect(watch.closed).resolves.toEqual({
            code: 142,
            reason: 'Session taken over: someone else',
        });
        expect(watch.notices.at(-1)).toEqual({
            kind: 'disconnected',
            reasonCode: 142,
            reason: 'Session taken over: someone else',
        });
        expect(watch.errors.map(({ message: words }) => words)).toEqual([
            'Disconnected by the broker: Session taken over: someone else (142)',
        ]);
    });
});

describe('what a broker sends that is not taken', () => {
    it.each<[MqttVersion, number[]]>([
        ['5', [0xe0, 0x01, 149]],
        ['3.1.1', []],
    ])('cuts MQTT %s before holding a message past the cap', async (version, goodbye) => {
        const { watch, peer } = await connected(version, {}, { maximumPayloadBytes: 1_000 });

        // The header alone announces 2 MiB: none of the body has to travel.
        peer()?.write(Buffer.from([0x30, 0x80, 0x80, 0x80, 0x01]));

        await expect(watch.closed).resolves.toMatchObject({ code: 149 });
        expect(watch.errors).toMatchObject([{ reason: 'too-large' }]);
        expect(watch.messages).toEqual([]);

        const told = goodbye.length > 0;

        await waitFor(() => {
            expect(peer()?.received.some(({ cmd }) => cmd === 'disconnect')).toBe(told);
            expect(peer()?.gone()).toBe(true);
        });
    });

    it('takes a message of exactly the cap', async () => {
        const { watch, peer } = await connected('3.1.1', {}, { maximumPayloadBytes: 1_000 });

        // Topic (2 + 1) and the payload.
        peer()?.send(message({ payload: 'x'.repeat(997) }));

        await waitFor(() => {
            expect(watch.messages).toHaveLength(1);
        });
        expect(watch.client.state).toBe('open');
    });

    it('cuts a length that does not end', async () => {
        const { watch, peer } = await connected('5');

        peer()?.write(Buffer.from([0x30, 0xff, 0xff, 0xff, 0xff]));

        await watch.closed;

        expect(watch.errors).toMatchObject([{ reason: 'protocol' }]);
    });

    it('cuts a packet the protocol cannot spell', async () => {
        const { watch, peer } = await connected('5');

        // A PUBLISH of QoS 3.
        peer()?.write(Buffer.from([0x36, 0x03, 0, 1, 0x61]));

        await watch.closed;

        expect(watch.errors).toMatchObject([{ reason: 'protocol' }]);
    });
});
