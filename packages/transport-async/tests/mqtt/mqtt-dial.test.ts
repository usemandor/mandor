import { createServer, type AddressInfo } from 'node:net';
import { once } from 'node:events';

import { describe, expect, it } from 'vitest';

import { dialMqtt } from '../../src/mqtt/mqtt-dial.js';
import { startSilentServer } from '../support/network-servers.js';
import { startSocksProxy } from '../support/socks-proxy.js';

/** A port nothing listens on: one that just closed. */
async function closedPort(): Promise<number> {
    const server = createServer().listen(0, '127.0.0.1');

    await once(server, 'listening');

    const { port } = server.address() as AddressInfo;

    server.close();
    await once(server, 'close');

    return port;
}

describe('the line to a broker', () => {
    it.each([
        ['mqtt', 1883],
        ['mqtts', 8883],
    ])('asks for the port of %s when the address names none', async (scheme, port) => {
        const asked: string[] = [];
        const proxy = createServer((socket) => {
            socket.once('data', (data) => {
                asked.push(data.toString('utf8').split('\r\n')[0] ?? '');
                socket.destroy();
            });
        });

        await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));

        const through = `http://127.0.0.1:${String((proxy.address() as AddressInfo).port)}`;
        const url = new URL(`${scheme}://127.0.0.1`);

        await expect(
            dialMqtt(url, { proxy: { url: through } }, new AbortController().signal),
        ).rejects.toThrow();
        expect(asked).toEqual([`CONNECT 127.0.0.1:${String(port)} HTTP/1.1`]);
        proxy.close();
    });

    it('lets go of a tunnel that arrives after the dial was given up', async () => {
        let tunnel = (): void => undefined;
        const held = new Promise<void>((resolve) => {
            tunnel = resolve;
        });
        const server = await startSilentServer();
        const proxy = await startSocksProxy(held);
        const abort = new AbortController();
        const url = new URL(`mqtt://127.0.0.1:${String(server.port)}`);
        const dial = dialMqtt(url, { proxy: { url: proxy.url } }, abort.signal);
        const failed = expect(dial).rejects.toThrow();

        await expect.poll(() => proxy.targets).toHaveLength(1);
        abort.abort();
        tunnel();
        await failed;
        await expect.poll(() => server.held()).toBe(0);
        await proxy.close();
        await server.close();
    });

    it.each(['mqtt', 'mqtts', 'ws', 'wss'])(
        'ends the wait of a %s dial that is given up',
        async (scheme) => {
            const silent = await startSilentServer();
            const abort = new AbortController();
            const url = new URL(`${scheme}://127.0.0.1:${String(silent.port)}`);
            const dial = dialMqtt(url, {}, abort.signal);
            const failed = expect(dial).rejects.toThrow();

            abort.abort();
            await failed;
            await expect.poll(() => silent.held()).toBe(0);
            await silent.close();
        },
    );

    it.each(['mqtt', 'mqtts', 'ws', 'wss'])('rejects a %s dial nothing answers', async (scheme) => {
        const url = new URL(`${scheme}://127.0.0.1:${String(await closedPort())}`);
        const dial = dialMqtt(url, {}, new AbortController().signal);

        await expect(dial).rejects.toMatchObject({ code: 'ECONNREFUSED' });
    });
});
