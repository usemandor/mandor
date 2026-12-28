import { createServer, type Server } from 'node:http';
import net, { type AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { watchManager } from '../support/manager-watch.js';

let servers: Server[] | net.Server[] = [];
let watched: ReturnType<typeof watchManager>;

beforeEach(() => {
    watched = watchManager();
});

afterEach(async () => {
    watched.manager.disposeAll();

    for (const server of servers) {
        await new Promise((resolve) => server.close(resolve));
    }

    servers = [];
});

async function listening(server: Server | net.Server): Promise<string> {
    servers = [...servers, server] as Server[];
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    return `127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

/** An HTTP proxy that answers every tunnel with this status, or cuts it when there is none. */
function httpProxy(status?: string): Promise<string> {
    const server = createServer();

    server.on('connect', (_request, socket) => {
        if (status === undefined) {
            socket.destroy();

            return;
        }

        socket.end(`HTTP/1.1 ${status}\r\nContent-Length: 0\r\n\r\n`);
    });

    return listening(server);
}

/** A SOCKS5 proxy that turns down every way in it is offered. */
function shutSocksProxy(): Promise<string> {
    return listening(
        net.createServer((socket) => {
            socket.once('data', () => {
                socket.end(Buffer.from([5, 0xff]));
            });
        }),
    );
}

async function refusalThrough(proxyUrl: string, transport: 'websocket' | 'socketio') {
    const url = transport === 'socketio' ? 'http://nada.test' : 'ws://nada.test';
    const opened = watched.manager.open({
        connectionId: 'gateway',
        transport,
        url,
        proxy: { url: proxyUrl },
    });

    return opened.then(
        () => ({ reason: 'opened', message: '' }),
        (error: unknown) => error as { reason: string; message: string },
    );
}

describe('why a connection the proxy stops could not open', () => {
    it.each([
        ['asks who it is', '407 Proxy Authentication Required', '', 'proxy-auth'],
        ['refuses who it is', '407 Proxy Authentication Required', 'ana:secreto@', 'proxy-refused'],
        ['answers 502 to the tunnel', '502 Bad Gateway', 'ana:secreto@', 'proxy-failed'],
        ['hangs up on the tunnel', undefined, '', 'proxy-failed'],
    ])('says so when the HTTP proxy %s', async (_named, status, credentials, reason) => {
        const address = await httpProxy(status);
        const refusal = await refusalThrough(`http://${credentials}${address}`, 'websocket');

        expect(refusal.reason).toBe(reason);
        expect(refusal.message).toContain(`proxy ${address}: `);
        expect(refusal.message).not.toContain('secreto');
    });

    it('says so over Socket.IO too', async () => {
        const address = await httpProxy('407 Proxy Authentication Required');
        const refusal = await refusalThrough(`http://${address}`, 'socketio');

        expect(refusal.reason).toBe('proxy-auth');
    });

    it('says the SOCKS proxy asks who it is when it takes no way in', async () => {
        const address = await shutSocksProxy();
        const refusal = await refusalThrough(`socks5h://${address}`, 'websocket');

        expect(refusal.reason).toBe('proxy-auth');
        expect(refusal.message).toContain(`proxy ${address}: `);
    });

    it.each(['http://', 'http://ana:secreto@nada.test:99999'])(
        'names the proxy address that is no URL: %s',
        async (proxyUrl) => {
            const refusal = await refusalThrough(proxyUrl, 'websocket');

            expect(refusal.reason).toBe('proxy-url');
            expect(refusal.message).not.toContain('secreto');
        },
    );

    it.each(['http', 'socks5h'])('names the %s proxy that is off', async (scheme) => {
        const address = await httpProxy();

        await new Promise((resolve) => servers.pop()?.close(resolve));

        const refusal = await refusalThrough(`${scheme}://ana:secreto@${address}`, 'websocket');

        expect(refusal.reason).toBe('proxy-failed');
        expect(refusal.message).toContain(`proxy ${address}: `);
        expect(refusal.message).not.toContain('secreto');
    });
});
