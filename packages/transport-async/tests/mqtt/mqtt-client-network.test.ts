import { afterEach, describe, expect, it } from 'vitest';

import type { MqttClientOptions } from '../../src/mqtt/mqtt-client-options.js';
import { startBroker, type Broker, type BrokerOptions } from '../support/mqtt-broker.js';
import { packetOf, watchMqtt, type MqttWatch } from '../support/mqtt-watch.js';
import {
    startRefusingProxy,
    startTunnelProxy,
    TLS,
    type Closable,
} from '../support/network-servers.js';
import { startSocksProxy } from '../support/socks-proxy.js';

type Transport = NonNullable<BrokerOptions['transport']>;

const TRANSPORTS: readonly Transport[] = ['tcp', 'tls', 'ws', 'wss'];
const SECURE: readonly Transport[] = ['tls', 'wss'];
const PROXIES = { http: startTunnelProxy, socks5h: startSocksProxy } as const;

const closers: (() => unknown)[] = [];

async function started<Server extends Closable>(server: Promise<Server>): Promise<Server> {
    const value = await server;

    closers.push(() => value.close());

    return value;
}

function dialing(url: string, options: MqttClientOptions = {}): MqttWatch {
    const watch = watchMqtt(url, options);

    closers.push(() => {
        watch.client.dispose();
    });
    watch.client.open();

    return watch;
}

/** The same broker by the name its certificate carries. */
function named({ url }: Broker): string {
    return url.replace('127.0.0.1', 'localhost');
}

afterEach(async () => {
    for (const close of closers.splice(0).reverse()) {
        await close();
    }
});

describe('the network an MQTT connection dials through', () => {
    it.each(TRANSPORTS)('connects over %s', async (transport) => {
        const server = await started(startBroker({ transport }));
        const watch = dialing(named(server), { tls: { ca: TLS.cert } });

        await watch.opened;
        watch.client.send('x', { event: 'a' });

        expect(await packetOf(() => server.peers[0], 'publish')).toMatchObject({ topic: 'a' });
    });

    it.each(SECURE)('refuses the certificate of %s that nothing vouches for', async (transport) => {
        const server = await started(startBroker({ transport }));
        const watch = dialing(named(server));

        await watch.closed;

        expect(watch.errors[0]?.message).toMatch(/self[- ]signed/u);
        expect(server.peers).toEqual([]);
    });

    it.each(SECURE)('does not check it over %s when told not to', async (transport) => {
        const server = await started(startBroker({ transport }));
        const watch = dialing(named(server), { verifyCertificate: false });

        await watch.opened;

        expect(watch.states.at(-1)).toBe('open');
    });

    it.each(SECURE)('asks %s for its certificate by the name of the host', async (transport) => {
        const server = await started(startBroker({ transport }));
        const watch = dialing(named(server), { tls: { ca: TLS.cert } });

        await watch.opened;

        expect(server.peers[0]?.greeting.servername).toBe('localhost');
    });

    it.each(SECURE)('names no host over %s to an IP address', async (transport) => {
        const server = await started(startBroker({ transport }));
        const watch = dialing(server.url, { tls: { ca: TLS.cert } });

        await watch.opened;

        expect(server.peers[0]?.greeting.servername).toBeFalsy();
    });

    it('offers the protocols of the TLS handshake it was given', async () => {
        const server = await started(startBroker({ transport: 'tls' }));
        const watch = dialing(named(server), {
            tls: { ca: TLS.cert },
            mqtt: { alpn: ['x-amzn-mqtt-ca'] },
        });

        await watch.opened;

        expect(server.peers[0]?.greeting.alpn).toBe('x-amzn-mqtt-ca');
    });

    it('offers none when none is given', async () => {
        const server = await started(startBroker({ transport: 'tls' }));
        const watch = dialing(named(server), { tls: { ca: TLS.cert }, mqtt: { alpn: [] } });

        await watch.opened;

        expect(server.peers[0]?.greeting.alpn).toBeFalsy();
    });

    it('asks a WebSocket for the mqtt subprotocol, beside what was asked for', async () => {
        const server = await started(startBroker({ transport: 'ws' }));
        const watch = dialing(server.url, { subprotocols: ['mqttv3.1', 'mqtt'] });

        await watch.opened;

        expect(server.peers[0]?.greeting.subprotocols).toEqual(['mqttv3.1', 'mqtt']);
    });

    it('writes binary frames over a WebSocket, whatever the payload', async () => {
        const server = await started(startBroker({ transport: 'ws' }));
        const watch = dialing(server.url);

        await watch.opened;
        watch.client.send('text', { event: 'a' });
        await packetOf(() => server.peers[0], 'publish');

        expect(server.peers[0]?.greeting.subprotocols).toEqual(['mqtt']);
        expect(server.peers[0]?.greeting.binary).not.toContain(false);
    });

    it('measures a WebSocket message by its packets, not by its frame', async () => {
        const server = await started(startBroker({ transport: 'ws' }));
        const watch = dialing(server.url, { maximumPayloadBytes: 1_000 });

        await watch.opened;
        // The header of a PUBLISH that announces 2 MiB.
        server.peers[0]?.write(Buffer.from([0x30, 0x80, 0x80, 0x80, 0x01]));
        await watch.closed;

        expect(watch.errors).toMatchObject([{ reason: 'too-large' }]);
    });

    it('refuses the certificate of the client it cannot open before dialing', () => {
        const watch = watchMqtt('mqtts://127.0.0.1:1', {
            tls: { pfx: TLS.pfx, passphrase: 'wrong' },
        });

        expect(() => {
            watch.client.open();
        }).toThrow(expect.objectContaining({ name: 'ClientCertError' }));
        expect(watch.states).toEqual([]);
    });
});

/** With `socks5h` the name is the proxy's to resolve, as it is behind an HTTP one. */
function through(scheme: string, { url }: { url: string }): { url: string } {
    return { url: url.replace(/^socks5:/u, `${scheme}:`) };
}

describe.each(Object.entries(PROXIES))('through a %s proxy', (scheme, start) => {
    it.each(TRANSPORTS)('tunnels a %s connection', async (transport) => {
        const server = await started(startBroker({ transport }));
        const proxy = await started<Closable & { url: string; targets: string[] }>(start());
        const watch = dialing(named(server), {
            proxy: through(scheme, proxy),
            tls: { ca: TLS.cert },
        });

        await watch.opened;

        expect(proxy.targets).toHaveLength(1);
        expect(proxy.targets[0]).toMatch(new RegExp(`:${String(server.port)}$`, 'u'));
    });

    it('asks for the certificate by the name of the host', async () => {
        const server = await started(startBroker({ transport: 'tls' }));
        const proxy = await started<Closable & { url: string }>(start());
        const watch = dialing(named(server), {
            proxy: through(scheme, proxy),
            tls: { ca: TLS.cert },
        });

        await watch.opened;

        expect(server.peers[0]?.greeting.servername).toBe('localhost');
    });
});

describe('a proxy that says no', () => {
    it.each(TRANSPORTS)('is the one blamed over %s', async (transport) => {
        const server = await started(startBroker({ transport }));
        const proxy = await started(startRefusingProxy());
        const watch = dialing(named(server), { proxy: { url: proxy.url } });

        await watch.closed;

        expect(watch.errors).toMatchObject([{ name: 'ProxyDialError', reason: 'proxy-failed' }]);
        expect(server.peers).toEqual([]);
    });
});
