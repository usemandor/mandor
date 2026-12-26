import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { requestThrough, type ThroughRequest } from '../../src/network/request-through.js';

const servers: Server[] = [];

afterEach(async () => {
    await Promise.all(
        servers.splice(0).map(async (server) => {
            server.closeAllConnections();
            server.close();
            await once(server, 'close');
        }),
    );
});

/** A server that writes down what it was asked and answers it back. */
async function echo(asked: string[]): Promise<URL> {
    const server = createServer((request, response) => {
        asked.push(request.url ?? '');
        response.end(`${String(request.method)} ${String(request.url)}`);
    });

    servers.push(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');

    return new URL(`http://127.0.0.1:${String((server.address() as AddressInfo).port)}/a?b=1`);
}

const through = requestThrough(() => Promise.resolve({ tls: {} }), 1024);

function get(signal: AbortSignal): ThroughRequest {
    return { method: 'GET', headers: [], body: undefined, signal };
}

describe('one request by the network of this machine', () => {
    /** What the request goes out through loads with the first one: a cancel meanwhile holds. */
    it('dials nothing when it is cancelled before what it goes out through has loaded', async () => {
        const cancel = new AbortController();
        const asked: string[] = [];
        const url = await echo(asked);
        const pending = through(url, get(cancel.signal));

        cancel.abort(new Error('stopped by the person'));

        await expect(pending).rejects.toThrow('stopped by the person');
        expect(asked).toEqual([]);
    });

    it('hands back every line of a header the server repeated', async () => {
        const server = createServer((_request, response) => {
            response.writeHead(200, { 'set-cookie': ['a=1', 'b=2'], 'x-one': 'yes' });
            response.end();
        });

        servers.push(server);
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');

        const port = String((server.address() as AddressInfo).port);
        const url = new URL(`http://127.0.0.1:${port}/`);
        const answer = await through(url, get(new AbortController().signal));

        expect(answer.headers.getSetCookie()).toEqual(['a=1', 'b=2']);
        expect(answer.headers.get('x-one')).toBe('yes');
    });

    it('hands back what the server answered', async () => {
        const url = await echo([]);
        const answer = await through(url, get(new AbortController().signal));

        expect(answer.status).toBe(200);
        expect(new TextDecoder().decode(answer.body)).toBe('GET /a?b=1');
    });
});
