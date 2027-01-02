import { afterEach, describe, expect, it } from 'vitest';

import { dialTcp, hostOf } from '../../src/client/tcp-dial.js';
import { startSilentServer, type Closable } from '../support/network-servers.js';
import { startStompServer } from '../support/stomp-server.js';

const PLAIN = { port: 1, secure: false };
const servers: Closable[] = [];

afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.close()));
});

describe('the host of an address (hostOf)', () => {
    it.each([
        ['mqtt://Plant.Example', 'plant.example'],
        ['mqtt://bücher.example', 'xn--bcher-kva.example'],
        ['stomp://[::1]:61613', '::1'],
        ['stomp://10.0.0.7', '10.0.0.7'],
        ['stomp://my_broker', 'my_broker'],
        ['stomp://a%25b', 'a%b'],
    ])('%s is dialed as %s', (url, host) => {
        expect(hostOf(new URL(url))).toBe(host);
    });
});

describe('opening the bare socket of an address', () => {
    it('answers it connected', async () => {
        const server = await startStompServer('tcp');
        const attempt = new AbortController();

        servers.push(server);

        const socket = await dialTcp(new URL(server.url), PLAIN, {}, attempt.signal);

        expect(socket.remotePort).toBe(server.port);
        socket.destroy();
    });

    it('gives up when its attempt is cut', async () => {
        const server = await startSilentServer();
        const attempt = new AbortController();

        servers.push(server);

        const dialling = dialTcp(
            new URL(`stomps://127.0.0.1:${String(server.port)}`),
            { port: 1, secure: true },
            {},
            attempt.signal,
        );

        attempt.abort();

        await expect(dialling).rejects.toThrow('abort');
    });
});
