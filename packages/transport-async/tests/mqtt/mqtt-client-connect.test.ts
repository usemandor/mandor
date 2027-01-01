import { afterEach, describe, expect, it } from 'vitest';

import type { MqttVersion } from '../../src/mqtt/mqtt-settings.js';
import { startBroker, type Broker, type BrokerOptions } from '../support/mqtt-broker.js';
import { packetOf, watchMqtt } from '../support/mqtt-watch.js';
import type { Closable } from '../support/network-servers.js';
import { waitFor } from '../support/wait-for.js';

const VERSIONS: readonly MqttVersion[] = ['3.1.1', '5'];

const running: Closable[] = [];

async function broker(options: BrokerOptions = {}): Promise<Broker> {
    const started = await startBroker(options);

    running.push(started);

    return started;
}

afterEach(async () => {
    await Promise.all(running.splice(0).map((server) => server.close()));
});

describe.each(VERSIONS)('the CONNECT of MQTT %s', (version) => {
    const level = version === '5' ? 5 : 4;

    it('is open only once the broker accepted it', async () => {
        let accept = (): void => undefined;
        const server = await broker({
            behaviour: (packet, peer) => {
                if (packet.cmd !== 'connect') {
                    return undefined;
                }

                accept = () => {
                    const code = level === 5 ? { reasonCode: 0 } : { returnCode: 0 };

                    peer.send({ cmd: 'connack', sessionPresent: false, ...code });
                };

                return true;
            },
        });
        const watch = watchMqtt(server.url, { mqtt: { version } });

        watch.client.open();
        await packetOf(() => server.peers[0], 'connect');

        expect(watch.client.state).toBe('connecting');

        accept();
        await watch.opened;

        expect(watch.states).toEqual(['connecting', 'open']);
        watch.client.dispose();
    });

    it('carries what the connection was opened with', async () => {
        const server = await broker();
        const watch = watchMqtt(server.url, {
            mqtt: {
                version,
                clientId: 'desk',
                username: 'ana',
                password: 'secret',
                keepaliveSeconds: 12,
                cleanSession: false,
                will: { topic: 'gone', message: 'bye', qos: 1, retain: true },
            },
        });

        watch.client.open();
        await watch.opened;

        const connect = await packetOf(() => server.peers[0], 'connect');

        expect(connect).toMatchObject({
            protocolVersion: level,
            clientId: 'desk',
            username: 'ana',
            keepalive: 12,
            clean: false,
            will: { topic: 'gone', qos: 1, retain: true },
        });
        expect(connect.password?.toString()).toBe('secret');
        expect(connect.will?.payload.toString()).toBe('bye');
        watch.client.dispose();
    });

    it('starts clean, with a keepalive of a minute and no name unless told otherwise', async () => {
        const server = await broker();
        const watch = watchMqtt(server.url, { mqtt: { version } });

        watch.client.open();
        await watch.opened;

        const connect = await packetOf(() => server.peers[0], 'connect');

        expect(connect).toMatchObject({ clientId: '', clean: true, keepalive: 60 });
        expect(connect.username).toBeUndefined();
        expect(connect.password).toBeUndefined();
        expect(connect.will).toBeUndefined();
        expect(watch.notices).toEqual([
            { kind: 'connected', sessionPresent: false, keepaliveSeconds: 60 },
        ]);
        watch.client.dispose();
    });

    it('says whether the broker kept the session', async () => {
        const server = await broker({
            behaviour: (packet, peer) => {
                if (packet.cmd !== 'connect') {
                    return undefined;
                }

                const code = level === 5 ? { reasonCode: 0 } : { returnCode: 0 };

                peer.send({ cmd: 'connack', sessionPresent: true, ...code });

                return true;
            },
        });
        const watch = watchMqtt(server.url, {
            mqtt: { version, clientId: 'desk', cleanSession: false },
        });

        watch.client.open();
        await watch.opened;

        expect(watch.notices[0]).toMatchObject({ clientId: 'desk', sessionPresent: true });
        expect(watch.client.subscriptions.sessionResumed).toBe(true);
        watch.client.dispose();
    });

    it('says the line went before any CONNACK', async () => {
        const server = await broker({
            behaviour: (packet, peer) => {
                if (packet.cmd === 'connect') {
                    peer.cut();
                }

                return true;
            },
        });
        const watch = watchMqtt(server.url, { mqtt: { version } });

        watch.client.open();

        await expect(watch.closed).resolves.toEqual({ code: 0, reason: '' });
        expect(watch.states).toEqual(['connecting', 'error', 'closed']);
        expect(watch.errors.map(({ message }) => message)).toEqual([
            'the broker closed the connection before answering the CONNECT',
        ]);
    });

    it('gives up on a broker that never answers', async () => {
        const server = await broker({ mute: true });
        const watch = watchMqtt(server.url, { mqtt: { version }, handshakeTimeoutMs: 100 });

        watch.client.open();
        await watch.closed;

        expect(watch.errors.map(({ message }) => message)).toEqual([
            'Opening handshake has timed out',
        ]);
        await waitFor(() => {
            expect(server.peers[0]?.gone()).toBe(true);
        });
    });
});

describe('what a CONNACK says', () => {
    it('refuses with the code and the words of a 3.1.1 broker', async () => {
        const server = await broker({
            behaviour: (packet, peer) => {
                if (packet.cmd === 'connect') {
                    peer.send({ cmd: 'connack', sessionPresent: false, returnCode: 4 });
                }

                return true;
            },
        });
        const watch = watchMqtt(server.url, { mqtt: { version: '3.1.1' } });

        watch.client.open();

        await expect(watch.closed).resolves.toEqual({
            code: 4,
            reason: 'Bad user name or password',
        });
        expect(watch.states).toEqual(['connecting', 'error', 'closed']);
        expect(watch.errors[0]).toMatchObject({
            reason: 'rejected',
            answer: 'Connection refused: Bad user name or password (4)',
        });
    });

    it('refuses with the reason string of an MQTT 5 broker', async () => {
        const server = await broker({
            behaviour: (packet, peer) => {
                if (packet.cmd === 'connect') {
                    peer.send({
                        cmd: 'connack',
                        sessionPresent: false,
                        reasonCode: 135,
                        properties: { reasonString: 'not on the list' },
                    });
                }

                return true;
            },
        });
        const watch = watchMqtt(server.url);

        watch.client.open();

        await expect(watch.closed).resolves.toEqual({
            code: 135,
            reason: 'Not authorized: not on the list',
        });
        expect(watch.errors.map(({ message }) => message)).toEqual([
            'Connection refused: Not authorized: not on the list (135)',
        ]);
    });

    it('names the client when the broker named it', async () => {
        const server = await broker({
            behaviour: (packet, peer) => {
                if (packet.cmd !== 'connect') {
                    return undefined;
                }

                peer.send({
                    cmd: 'connack',
                    sessionPresent: false,
                    reasonCode: 0,
                    properties: { assignedClientIdentifier: 'auto-7', serverKeepAlive: 5 },
                });

                return true;
            },
        });
        const watch = watchMqtt(server.url);

        watch.client.open();
        await watch.opened;

        expect(watch.notices).toEqual([
            { kind: 'connected', clientId: 'auto-7', sessionPresent: false, keepaliveSeconds: 5 },
        ]);
        watch.client.dispose();
    });

    it('pings at the keepalive the broker set, over the longer one asked', async () => {
        const server = await broker({
            behaviour: (packet, peer) => {
                if (packet.cmd !== 'connect') {
                    return undefined;
                }

                peer.send({
                    cmd: 'connack',
                    sessionPresent: false,
                    reasonCode: 0,
                    properties: { serverKeepAlive: 1 },
                });

                return true;
            },
        });
        const watch = watchMqtt(server.url, { mqtt: { keepaliveSeconds: 600 } });

        watch.client.open();
        const ping = await packetOf(() => server.peers[0], 'pingreq');

        expect(ping.cmd).toBe('pingreq');
        watch.client.dispose();
    });

    it('is refused when what answers is no broker', async () => {
        const server = await broker({
            behaviour: (packet, peer) => {
                if (packet.cmd === 'connect') {
                    peer.write(Buffer.from('HTTP/1.1 400 Bad Request\r\n\r\n'));
                }

                return true;
            },
        });
        // The wait for a CONNACK is not what ends this one: what arrived already cannot be read.
        const watch = watchMqtt(server.url, { handshakeTimeoutMs: 600_000 });

        watch.client.open();
        await watch.closed;

        expect(watch.errors).toMatchObject([
            { reason: 'foreign', message: 'what answers does not speak MQTT' },
        ]);
    });

    it('says the port that refuses the socket', async () => {
        const server = await startBroker();
        const { url } = server;

        await server.close();

        const watch = watchMqtt(url);

        watch.client.open();
        await watch.closed;

        expect(watch.errors).toMatchObject([{ code: 'ECONNREFUSED' }]);
    });
});
