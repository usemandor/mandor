import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer, request as forward, type Server } from 'node:http';
import { createServer as createSecureServer, type Server as SecureServer } from 'node:https';
import { connect, createServer as createNetServer, type AddressInfo, type Socket } from 'node:net';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { fetchThrough } from '../../src/network/fetch-through.js';
import type { DialNetwork } from '../../src/network/network-for.js';

const servers: (Server | SecureServer)[] = [];

/** The self-signed pair of the tests: no authority the machine trusts signed it. */
const PAIR = {
    cert: readFileSync(fileURLToPath(new URL('support/tls/cert.pem', import.meta.url))),
    key: readFileSync(fileURLToPath(new URL('support/tls/key.pem', import.meta.url))),
};

afterEach(async () => {
    await Promise.all(
        servers.splice(0).map(async (server) => {
            server.closeAllConnections();
            server.close();
            await once(server, 'close');
        }),
    );
});

async function listening(server: Server | SecureServer): Promise<string> {
    servers.push(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');

    return `127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

/** A token endpoint that answers what it was asked, with the status the path names. */
async function endpoint(): Promise<string> {
    const server = createServer((request, response) => {
        let body = '';

        request.setEncoding('utf8');
        request.on('data', (chunk: string) => {
            body += chunk;
        });
        request.on('end', () => {
            const status = Number(request.url?.slice(1)) || 200;

            response.writeHead(status, { 'content-type': 'application/json', 'x-seen': 'yes' });
            response.end(
                status === 204 ? undefined : JSON.stringify({ method: request.method, body }),
            );
        });
    });

    return `http://${await listening(server)}`;
}

/** An HTTP proxy that writes down every target it was asked for, tunnelled or forwarded. */
async function proxy(asked: string[]): Promise<string> {
    const server = createServer((request, response) => {
        asked.push(new URL(request.url ?? '').host);
        request.pipe(
            forward(
                request.url ?? '',
                { method: request.method, headers: request.headers },
                (answer) => {
                    response.writeHead(answer.statusCode ?? 502, answer.headers);
                    answer.pipe(response);
                },
            ),
        );
    });

    server.on('connect', (request, client, head) => {
        const target = request.url ?? '';
        const [host = '', port = ''] = target.split(':');
        const upstream = connect(Number(port), host, () => {
            asked.push(target);
            client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
            upstream.write(head);
            upstream.pipe(client);
            client.pipe(upstream);
        });
    });

    return `http://${await listening(server)}`;
}

/** An endpoint that never stops answering: chunk after chunk until the client hangs up. */
async function endless(): Promise<string> {
    const server = createServer((_request, response) => {
        const chunk = Buffer.alloc(64 * 1024, 'x');

        response.writeHead(200, { 'content-type': 'application/json' });
        response.on('drain', () => response.write(chunk));
        response.write(chunk);
    });

    return `http://${await listening(server)}`;
}

function through(network: DialNetwork): ReturnType<typeof fetchThrough> {
    return fetchThrough(() => Promise.resolve(network));
}

const POST = {
    body: new URLSearchParams({ grant_type: 'client_credentials' }),
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    method: 'POST' as const,
    redirect: 'manual' as const,
};

/** A port nobody listens on: a dial there is refused by the machine unless something fails first. */
async function closedPort(): Promise<number> {
    const holder = createNetServer();

    holder.listen(0, '127.0.0.1');
    await once(holder, 'listening');

    const address = holder.address();
    const port = address !== null && typeof address === 'object' ? address.port : 0;

    holder.close();
    await once(holder, 'close');

    return port;
}

/** The code of the system error under a fetch that failed; nothing when it failed otherwise. */
async function causeCodeOf(network: DialNetwork, url: string): Promise<unknown> {
    const failure = await through(network)(url, POST).then(
        () => undefined,
        (error: unknown) => error,
    );

    if (failure instanceof Error && failure.cause instanceof Error && 'code' in failure.cause) {
        return failure.cause.code;
    }

    return undefined;
}

describe('a fetch that goes out by the network of this machine', () => {
    it('hands back what the endpoint answered: status, headers and body', async () => {
        const url = await endpoint();
        const answer = await through({ tls: {} })(`${url}/201`, POST);

        expect(answer.status).toBe(201);
        expect(answer.headers.get('x-seen')).toBe('yes');
        expect(await answer.json()).toEqual({
            method: 'POST',
            body: 'grant_type=client_credentials',
        });
    });

    it('reaches the endpoint through the proxy the network names', async () => {
        const asked: string[] = [];
        const url = await endpoint();
        const answer = await through({ proxy: { url: await proxy(asked) }, tls: {} })(
            `${url}/200`,
            POST,
        );

        expect(answer.status).toBe(200);
        expect(asked).toEqual([new URL(url).host]);
    });

    /** `socks5h:` asks the proxy to resolve the name, which a SOCKS5 proxy does anyway. */
    it.each(['socks5', 'socks5h'])('greets a %s proxy as SOCKS5', async (scheme) => {
        const versions: number[] = [];
        const socks = createNetServer((client) => {
            client.once('data', (greeting: Buffer) => {
                versions.push(greeting[0] ?? 0);
                // No method it offered is acceptable: the dial ends here, without waiting.
                client.end(Buffer.from([5, 0xff]));
            });
        });
        const url = await endpoint();

        socks.listen(0, '127.0.0.1');
        await once(socks, 'listening');

        const port = String((socks.address() as AddressInfo).port);

        try {
            await expect(
                through({ proxy: { url: `${scheme}://127.0.0.1:${port}` }, tls: {} })(url, POST),
            ).rejects.toThrow();
            expect(versions).toEqual([5]);
        } finally {
            socks.close();
            await once(socks, 'close');
        }
    });

    /** A bundle that cannot be read stops the dial itself, before the machine is asked to connect. */
    it('dials with the PKCS#12 bundle of the network, which a bad one fails before connecting', async () => {
        const url = `https://127.0.0.1:${String(await closedPort())}/`;

        expect(await causeCodeOf({ tls: {} }, url)).toBe('ECONNREFUSED');
        expect(await causeCodeOf({ tls: { pfx: new Uint8Array([1, 2, 3]) } }, url)).not.toBe(
            'ECONNREFUSED',
        );
    });

    /** `--insecure` covers what a run sends beside its requests: tokens and the sends of scripts. */
    it('reaches a server no authority vouches for only on a network that dials insecure', async () => {
        const server = createSecureServer(PAIR, (_request, response) => {
            response.writeHead(200, { 'content-type': 'application/json' });
            response.end('{}');
        });
        const url = `https://${await listening(server)}/token`;

        await expect(through({ tls: {} })(url, POST)).rejects.toThrow('fetch failed');
        expect((await through({ tls: {}, insecure: true })(url, POST)).status).toBe(200);
    });

    it('hands back an answer that carries no body', async () => {
        const url = await endpoint();
        const answer = await through({ tls: {} })(`${url}/204`, POST);

        expect(answer.status).toBe(204);
        expect(answer.body).toBeNull();
    });

    it('stops reading an answer that outgrows any token, instead of filling memory', async () => {
        const url = await endless();

        await expect(through({ tls: {} })(url, POST)).rejects.toThrow(
            'the answer is larger than 1 MB',
        );
    });

    /**
     * The host takes the connection and says nothing: the dial is still under way at the cancel, and
     * gives up by itself after ten seconds. A test limit under that is what tells both apart.
     */
    it(
        'fails as soon as it is cancelled, without waiting for the dial to give up',
        { timeout: 5_000 },
        async () => {
            const cancel = new AbortController();
            const accepted: Socket[] = [];
            const silent = createNetServer((socket) => {
                accepted.push(socket);
                cancel.abort();
            });

            silent.listen(0, '127.0.0.1');
            await once(silent, 'listening');

            const url = `https://127.0.0.1:${String((silent.address() as AddressInfo).port)}/token`;

            try {
                await expect(
                    through({ tls: {} })(url, { ...POST, signal: cancel.signal }),
                ).rejects.toMatchObject({ name: 'AbortError' });
            } finally {
                accepted.forEach((socket) => socket.destroy());
                silent.close();
                await once(silent, 'close');
            }
        },
    );

    /** What the request goes out through loads with the first one: a cancel meanwhile holds. */
    it('dials nothing when it is cancelled before what it goes out through has loaded', async () => {
        const cancel = new AbortController();
        const asked: string[] = [];
        const url = await listening(
            createServer((request, response) => {
                asked.push(request.url ?? '');
                response.end();
            }),
        );
        const pending = through({ tls: {} })(`http://${url}/token`, {
            ...POST,
            signal: cancel.signal,
        });

        cancel.abort();

        await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
        expect(asked).toEqual([]);
    });

    it('refuses a proxy it cannot speak instead of going straight', async () => {
        const url = await endpoint();

        await expect(
            through({ proxy: { url: 'ftp://127.0.0.1:1' }, tls: {} })(`${url}/200`, POST),
        ).rejects.toThrow('the proxy ftp: is not supported');
    });
});
