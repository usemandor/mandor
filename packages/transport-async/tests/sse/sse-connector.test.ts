import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClientCertError } from '../../src/client/client-cert-error.js';
import type { ClientTls } from '../../src/client/client-network.js';
import type { WsClientOptions } from '../../src/client/dial-options-of.js';
import { socketFailureReasonOf } from '../../src/client/socket-failure-reason.js';
import { sseConnectorOf } from '../../src/sse/sse-connector.js';
import {
    startRefusingProxy,
    startSilentServer,
    startTunnelProxy,
    TLS,
    type Closable,
} from '../support/network-servers.js';
import { startSocksProxy } from '../support/socks-proxy.js';
import { startSseServer } from '../support/sse-server.js';
import { watchSse, type SseWatch } from '../support/sse-watch.js';
import { knowingNoName } from '../support/unknown-names.js';
import { waitFor } from '../support/wait-for.js';

const opened: Closable[] = [];

afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(opened.splice(0).map((server) => server.close()));
});

async function started<Server extends Closable>(server: Promise<Server>): Promise<Server> {
    const value = await server;

    opened.push(value);

    return value;
}

const SECURE = { cert: TLS.cert, key: TLS.key };

function dialed(url: string, options: WsClientOptions = {}): SseWatch {
    const watched = watchSse(url, options);

    watched.client.open();

    return watched;
}

async function opens(watched: SseWatch): Promise<void> {
    await waitFor(() => {
        expect(watched.states).toEqual(['connecting', 'open']);
    });
    watched.client.dispose();
}

async function fails(watched: SseWatch, message: RegExp): Promise<void> {
    await waitFor(() => {
        expect(watched.errors.at(0)?.message).toMatch(message);
        expect(watched.closes).toEqual([0]);
    });
}

describe('the network a stream dials through', () => {
    it('trusts a private authority the connection names, and no other', async () => {
        const server = await started(startSseServer(undefined, SECURE));

        await opens(dialed(server.url, { tls: { ca: TLS.cert } }));
        await fails(dialed(server.url), /self[- ]signed/u);
    });

    it('opens to an unknown authority only when told not to verify it', async () => {
        const server = await started(startSseServer(undefined, SECURE));

        await opens(dialed(server.url, { verifyCertificate: false }));
    });

    it.each<[string, ClientTls]>([
        ['a PEM pair', { ca: TLS.cert, cert: TLS.cert, key: TLS.key }],
        ['a PKCS#12 bundle', { ca: TLS.cert, pfx: TLS.pfx, passphrase: TLS.passphrase }],
    ])('proves itself with %s to a server that demands a certificate', async (_, tls) => {
        const server = await started(
            startSseServer(undefined, {
                ...SECURE,
                ca: TLS.cert,
                requestCert: true,
                rejectUnauthorized: true,
            }),
        );

        await opens(dialed(server.url, { tls }));
    });

    it('tunnels through an HTTP proxy with the credentials of its url', async () => {
        const server = await started(startSseServer());
        const proxy = await started(startTunnelProxy());
        const url = proxy.url.replace('://', '://ana:s3cret@');

        await opens(dialed(server.url, { proxy: { url } }));

        expect(proxy.targets).toEqual([new URL(server.url).host]);
        expect(proxy.lastAuthorization()).toBe(
            `Basic ${Buffer.from('ana:s3cret').toString('base64')}`,
        );
    });

    it('checks the certificate of the server behind a proxy too', async () => {
        const server = await started(startSseServer(undefined, SECURE));
        const proxy = await started(startTunnelProxy());
        const through = { proxy: { url: proxy.url } };

        await opens(dialed(server.url, { ...through, tls: { ca: TLS.cert } }));
        await fails(dialed(server.url, through), /self[- ]signed/u);
    });

    it('tunnels through a SOCKS5 proxy', async () => {
        const server = await started(startSseServer());
        const proxy = await started(startSocksProxy());

        await opens(dialed(server.url, { proxy: { url: proxy.url } }));

        expect(proxy.targets).toEqual([new URL(server.url).host]);
    });

    /** An HTTP and a SOCKS agent stop a handshake that fails each in its own way. */
    it('checks the certificate of the server behind a SOCKS proxy too', async () => {
        const server = await started(startSseServer(undefined, SECURE));
        const proxy = await started(startSocksProxy());
        const through = { proxy: { url: proxy.url } };
        // The proxy of the test speaks IPv4: `localhost` may resolve to the other family.
        const url = server.url.replace('localhost', '127.0.0.1');

        await opens(dialed(url, { ...through, tls: { ca: TLS.cert } }));
        await fails(dialed(url, through), /self[- ]signed/u);
    });

    it.each([
        ['http', 80],
        ['https', 443],
    ])('asks a proxy for the port of %s when the address names none', async (scheme, port) => {
        const proxy = await started(startRefusingProxy());
        const watched = dialed(`${scheme}://events.example.invalid/`, {
            proxy: { url: proxy.url },
        });

        await waitFor(() => {
            expect(watched.errors.map(socketFailureReasonOf)).toEqual(['proxy-failed']);
        });
        expect(watched.errors[0]?.message).toContain('the proxy answered 403');
        expect(proxy.targets).toEqual([`events.example.invalid:${String(port)}`]);
    });

    /** Refused before dialing: node reads a certificate only once the socket is being secured. */
    it('dials nothing with a certificate no handshake can start with', () => {
        const watched = watchSse('https://localhost:1/', { tls: { cert: 'x', key: 'y' } });

        expect(() => {
            watched.client.open();
        }).toThrow(ClientCertError);
        expect(watched.states).toEqual(['connecting', 'closed']);
    });

    it('says a proxy failed when nobody listens at it', async () => {
        const watched = dialed('http://127.0.0.1:9/', { proxy: { url: 'socks5://127.0.0.1:1' } });

        await waitFor(() => {
            expect(watched.errors.map(socketFailureReasonOf)).toEqual(['proxy-failed']);
        });
    });

    it('lets go of a proxy that never opens the tunnel', async () => {
        const silent = await started(startSilentServer());
        const watched = dialed('http://127.0.0.1:9/', {
            handshakeTimeoutMs: 80, // timing-policy: the handshake deadline is the rule under test
            proxy: { url: `http://127.0.0.1:${String(silent.port)}` },
        });

        await fails(watched, /timed out/u);
        await vi.waitFor(async () => {
            expect(silent.reached()).toBe(1);
            expect(await silent.held()).toBe(0);
        });
    });

    it('reaches a name of this machine without asking the system', async () => {
        const server = await started(startSseServer());

        knowingNoName();

        await opens(dialed(server.url.replace('127.0.0.1', 'api.localhost')));

        expect(server.requests[0]?.headers.host).toMatch(/^api\.localhost:/u);
    });

    it('dials nothing once its attempt was given up', async () => {
        const server = await started(startSseServer());
        const cancel = new AbortController();
        const connect = sseConnectorOf({}, cancel.signal);
        const { hostname, port } = new URL(server.url);

        cancel.abort();

        const failure = await new Promise<Error | null>((resolve) => {
            connect({ hostname, port, protocol: 'http:' }, (...[error]) => {
                resolve(error);
            });
        });

        expect(failure?.name).toBe('AbortError');
        expect(server.requests).toEqual([]);
    });
});
