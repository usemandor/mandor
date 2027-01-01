import { generate } from 'mqtt-packet';
import { afterEach, describe, expect, it } from 'vitest';

import { MqttClient } from '../../src/mqtt/mqtt-client.js';
import type { MqttVersion } from '../../src/mqtt/mqtt-settings.js';
import { startBroker, type Broker, type BrokerOptions } from '../support/mqtt-broker.js';
import { watchManager } from '../support/manager-watch.js';
import { packetOf, watchMqtt } from '../support/mqtt-watch.js';
import { startSilentServer, type Closable } from '../support/network-servers.js';
import { waitFor } from '../support/wait-for.js';

const VERSIONS: readonly MqttVersion[] = ['3.1.1', '5'];
const SOCKETS = ['tcp', 'ws'] as const;

const running: Closable[] = [];

async function broker(options: BrokerOptions = {}): Promise<Broker> {
    const started = await startBroker(options);

    running.push(started);

    return started;
}

/** How many sockets and timers of this process keep it alive. */
function alive(): string[] {
    return process.getActiveResourcesInfo().filter((name) => /TCPSocket|Timeout/u.test(name));
}

/**
 * What is still alive once the sockets had their say. It counts turns of the loop and not a
 * clock: a timer of the test would be among the ones sought.
 */
async function left(most: number): Promise<string[]> {
    for (let turn = 0; turn < 100_000 && alive().length > most; turn += 1) {
        await new Promise((resolve) => setImmediate(resolve));
    }

    return alive();
}

afterEach(async () => {
    await Promise.all(running.splice(0).map((server) => server.close()));
});

describe.each(VERSIONS)('leaving an MQTT %s connection', (version) => {
    it.each(SOCKETS)('says goodbye over %s and lets go of the socket', async (transport) => {
        const server = await broker({ transport });
        const watch = watchMqtt(server.url, { mqtt: { version } });

        watch.client.open();
        await watch.opened;
        watch.client.close();

        await expect(watch.closed).resolves.toEqual({ code: 0, reason: '' });
        expect(watch.states).toEqual(['connecting', 'open', 'closing', 'closed']);
        expect(watch.errors).toEqual([]);
        await waitFor(() => {
            expect(server.peers[0]?.received.at(-1)?.cmd).toBe('disconnect');
            expect(server.peers[0]?.gone()).toBe(true);
        });
    });

    /** How a broker leaves that says nothing in MQTT: a restart, a proxy, an id taken over. */
    it.each(SOCKETS)('sees a broker that hangs up politely over %s', async (transport) => {
        const server = await broker({ transport });
        const watch = watchMqtt(server.url, { mqtt: { version } });

        watch.client.open();
        await watch.opened;
        server.peers[0]?.hangUp();
        await watch.closed;

        expect(watch.states).toEqual(['connecting', 'open', 'closed']);
    });

    it('cuts a broker that keeps the line after the goodbye', async () => {
        const server = await broker({ behaviour: (packet) => packet.cmd === 'disconnect' });
        const watch = watchMqtt(server.url, { mqtt: { version } });

        watch.client.open();
        await watch.opened;
        watch.client.close();
        await watch.closed;

        await waitFor(() => {
            expect(server.peers[0]?.gone()).toBe(true);
        });
    });

    it.each(SOCKETS)('goes quiet at once over %s by dispose, goodbye said', async (transport) => {
        const server = await broker({ transport });
        const watch = watchMqtt(server.url, { mqtt: { version } });

        watch.client.open();
        await watch.opened;
        watch.client.dispose();
        watch.client.dispose();
        watch.client.close();

        await waitFor(() => {
            expect(server.peers[0]?.gone()).toBe(true);
        });
        expect(server.peers[0]?.received.map(({ cmd }) => cmd)).toEqual(['connect', 'disconnect']);
        expect(watch.client.state).toBe('closed');
        expect(watch.states).toEqual(['connecting', 'open']);
        expect(watch.errors).toEqual([]);
    });

    it('says nothing of what was read before a dispose', async () => {
        const server = await broker();
        const watch = watchMqtt(server.url, { mqtt: { version } });

        watch.client.open();
        await watch.opened;

        const packet = generate(
            { cmd: 'publish', topic: 't', payload: 'x', qos: 0, dup: false, retain: false },
            { protocolVersion: version === '5' ? 5 : 4 },
        );

        server.peers[0]?.write(Buffer.concat(Array.from({ length: 50 }, () => packet)));
        await waitFor(() => {
            expect(watch.messages.length).toBeGreaterThan(0);
        });
        watch.client.dispose();

        const heard = watch.messages.length;

        await new Promise((resolve) => {
            setImmediate(resolve);
        });

        expect(watch.messages).toHaveLength(heard);
    });

    it.each(SOCKETS)('gives up a dial over %s that is closed halfway', async (transport) => {
        const server = await broker({ transport, mute: true });
        const watch = watchMqtt(server.url, { mqtt: { version } });

        watch.client.open();
        await packetOf(() => server.peers[0], 'connect');
        watch.client.close();

        await expect(watch.closed).resolves.toEqual({ code: 0, reason: '' });
        expect(watch.states).toEqual(['connecting', 'closing', 'closed']);
        expect(watch.errors).toEqual([]);
        await waitFor(() => {
            expect(server.peers[0]?.gone()).toBe(true);
        });
    });

    it('stays closed when the broker accepts while it is closing', async () => {
        const server = await broker({ mute: true });
        const watch = watchMqtt(server.url, { mqtt: { version } });
        const code = version === '5' ? { reasonCode: 0 } : { returnCode: 0 };

        watch.client.open();
        await packetOf(() => server.peers[0], 'connect');
        watch.client.close();
        server.peers[0]?.send({ cmd: 'connack', sessionPresent: false, ...code });
        server.peers[0]?.cut();
        await watch.closed;

        expect(watch.states).toEqual(['connecting', 'closing', 'closed']);
    });

    /** A broker that takes the CONNECT it already has would publish the will otherwise. */
    it('says goodbye behind a CONNECT that is not answered yet', async () => {
        const server = await broker({ behaviour: (packet) => packet.cmd === 'connect' });
        const watch = watchMqtt(server.url, { mqtt: { version } });

        watch.client.open();
        await packetOf(() => server.peers[0], 'connect');
        watch.client.close();
        await watch.closed;

        await waitFor(() => {
            expect(server.peers[0]?.received.map(({ cmd }) => cmd)).toEqual([
                'connect',
                'disconnect',
            ]);
        });
        expect(watch.errors).toEqual([]);
    });

    it.each(['mqtt', 'mqtts', 'ws', 'wss'])(
        'leaves no socket of a %s dial that is closed before it connects',
        async (scheme) => {
            const silent = await startSilentServer();

            running.push(silent);

            const watch = watchMqtt(`${scheme}://127.0.0.1:${String(silent.port)}`, {
                mqtt: { version },
            });

            watch.client.open();
            watch.client.close();
            await watch.closed;

            expect(watch.errors).toEqual([]);
            await expect.poll(() => silent.held()).toBe(0);
        },
    );

    it('leaves no timer nor socket behind', async () => {
        const server = await broker();
        const before = alive().length;
        const watch = watchMqtt(server.url, { mqtt: { version, keepaliveSeconds: 30 } });

        watch.client.open();
        await watch.opened;
        watch.client.close();
        await watch.closed;

        expect((await left(before)).length).toBeLessThanOrEqual(before);
    });
});

describe('a DISCONNECT of the broker read before a dispose', () => {
    it('is not said once the connection is gone', async () => {
        const server = await broker({
            behaviour: (packet, peer) => {
                if (packet.cmd !== 'connect') {
                    return undefined;
                }

                const answers = [
                    { cmd: 'connack', sessionPresent: false, reasonCode: 0 } as const,
                    { cmd: 'disconnect', reasonCode: 142 } as const,
                ];

                peer.write(
                    Buffer.concat(
                        answers.map((answer) => generate(answer, { protocolVersion: 5 })),
                    ),
                );

                return true;
            },
        });
        const said: string[] = [];
        // Disposed as the connection is told, with the DISCONNECT still in the same read.
        const client: MqttClient = new MqttClient(server.url, {
            onState: (state) => said.push(state),
            onMessage: () => undefined,
            onNotice: ({ kind }) => {
                said.push(kind);
                client.dispose();
            },
            onClose: () => said.push('close'),
            onError: (error) => said.push(error.message),
        });

        client.open();
        await waitFor(() => {
            expect(server.peers[0]?.gone()).toBe(true);
        });

        expect(said).toEqual(['connecting', 'open', 'connected']);
    });
});

describe('opening twice or with settings no CONNECT can say', () => {
    it('does not open a client that already has', () => {
        const watch = watchMqtt('mqtt://127.0.0.1:1');

        watch.client.open();

        expect(() => {
            watch.client.open();
        }).toThrow(expect.objectContaining({ name: 'WsClientError' }));
        watch.client.dispose();
    });

    it('does not open an address of another transport', () => {
        const watch = watchMqtt('http://127.0.0.1:1');

        expect(() => {
            watch.client.open();
        }).toThrow(expect.objectContaining({ name: 'SocketUrlError' }));
    });
});

describe('ten MQTT connections of a manager', () => {
    it('leave nothing alive once they are closed', async () => {
        const server = await broker();
        const before = alive().length;
        const { manager } = watchManager();
        const ids = Array.from({ length: 10 }, (_, index) => `broker-${String(index)}`);
        const subscriptions = [{ destination: 'a/#' }];
        const opening = { subscriptions, transport: 'mqtt' as const, url: server.url };

        await Promise.all(ids.map((connectionId) => manager.open({ connectionId, ...opening })));
        await Promise.all(ids.map((connectionId) => manager.close({ connectionId })));

        await waitFor(() => {
            expect(server.peers.filter((peer) => peer.gone())).toHaveLength(ids.length);
        });
        expect((await left(before)).length).toBeLessThanOrEqual(before);
    });
});
