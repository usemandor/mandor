import { afterEach, describe, expect, it } from 'vitest';

import { ClientCertError } from '../../src/client/client-cert-error.js';
import type { WsClientOptions } from '../../src/client/dial-options-of.js';
import { ProxyDialError } from '../../src/client/proxy-dial-error.js';
import type { StompLine } from '../../src/stomp/stomp-line.js';
import { stompLineOf } from '../../src/stomp/stomp-line-of.js';
import {
    startRefusingProxy,
    startSilentServer,
    startTunnelProxy,
    TLS,
    type Closable,
} from '../support/network-servers.js';
import { startSocksProxy } from '../support/socks-proxy.js';
import { startStompServer, type StompCarrier } from '../support/stomp-server.js';
import { waitFor } from '../support/wait-for.js';

const servers: Closable[] = [];
const lines: StompLine[] = [];

afterEach(async () => {
    lines.splice(0).forEach((line) => {
        line.dispose();
    });
    await Promise.all(servers.splice(0).map((server) => server.close()));
});

function kept<T extends Closable>(server: T): T {
    servers.push(server);

    return server;
}

/** A line and everything it reported. */
function dial(url: string, options: WsClientOptions = {}) {
    const seen = { opened: 0, bytes: '', errors: [] as Error[], closes: [] as number[] };
    const line = stompLineOf(
        new URL(url),
        {
            onOpen: () => {
                seen.opened += 1;
            },
            onBytes: (chunk) => {
                seen.bytes += Buffer.from(chunk).toString();
            },
            onError: (error) => seen.errors.push(error),
            onClose: (code) => seen.closes.push(code),
        },
        options,
    );

    lines.push(line);

    return { line, seen };
}

async function opened(seen: { opened: number }): Promise<void> {
    await waitFor(() => {
        expect(seen.opened).toBe(1);
    });
}

async function closedWith(seen: { closes: number[] }, code: number): Promise<void> {
    await waitFor(() => {
        expect(seen.closes).toEqual([code]);
    });
}

const CARRIERS: StompCarrier[] = ['tcp', 'tls', 'ws', 'wss'];

describe('the line of a STOMP address', () => {
    it.each(CARRIERS)('carries bytes both ways over %s and closes with 1000', async (carrier) => {
        const server = kept(
            await startStompServer(carrier, (frame, peer) => {
                peer.write(`${frame}!`);
            }),
        );
        const { line, seen } = dial(server.url, {
            tls: { ca: TLS.cert, cert: '', key: '', passphrase: '' },
        });

        await opened(seen);
        line.write(Buffer.from('ping\0'));

        await waitFor(() => {
            expect(seen.bytes).toBe('ping!');
        });

        expect(line.received()).toBeGreaterThan(0);

        line.close();
        await closedWith(seen, 1000);

        expect(seen.errors).toEqual([]);

        // A line that ended takes no more bytes, and says nothing of it.
        line.write(Buffer.from('late\0'));
    });

    it.each(CARRIERS)('tells a line the server cut over %s as 1006', async (carrier) => {
        const server = kept(
            await startStompServer(carrier, (_frame, peer) => {
                peer.cut();
            }),
        );
        const { line, seen } = dial(server.url, { verifyCertificate: false });

        await opened(seen);
        line.write(Buffer.from('x\0'));
        await closedWith(seen, 1006);
    });

    it.each(['tls', 'wss'] as const)(
        'refuses an untrusted certificate over %s',
        async (carrier) => {
            const server = kept(await startStompServer(carrier));
            const { seen } = dial(server.url);

            await closedWith(seen, 1006);

            expect(seen.errors[0]?.message).toMatch(/self.signed/iu);
            expect(seen.opened).toBe(0);
        },
    );

    it('dials a name, sending it as the server name over TLS', async () => {
        const server = kept(await startStompServer('tls'));
        const { seen } = dial(`stomps://localhost:${String(server.port)}`, {
            tls: { ca: TLS.cert, cert: '', key: '', passphrase: '' },
        });

        await opened(seen);
    });

    it('refuses a certificate that cannot be read before dialling', () => {
        const pfx = new Uint8Array([1, 2, 3]);
        const tls = { ca: '', cert: '', key: '', passphrase: '', pfx };

        expect(() => dial('stomps://127.0.0.1:1', { tls })).toThrow(ClientCertError);
    });

    it('tells a port nobody listens on', async () => {
        const server = await startStompServer('tcp');

        await server.close();

        const { seen } = dial(server.url);

        await closedWith(seen, 1006);

        expect(seen.errors[0]?.message).toContain('ECONNREFUSED');
    });
});

describe('the line through a proxy', () => {
    it.each([
        ['an HTTP', startTunnelProxy],
        ['a SOCKS', startSocksProxy],
    ])('tunnels a bare socket through %s proxy', async (_kind, start) => {
        const server = kept(
            await startStompServer('tcp', (frame, peer) => {
                peer.write(frame);
            }),
        );
        const proxy = kept(await start());
        const { line, seen } = dial(server.url, { proxy: { url: proxy.url } });

        await opened(seen);
        line.write(Buffer.from('through\0'));

        await waitFor(() => {
            expect(seen.bytes).toBe('through');
        });

        expect(proxy.targets).toEqual([`127.0.0.1:${String(server.port)}`]);
    });

    it('shakes TLS hands with the server through the tunnel', async () => {
        const server = kept(await startStompServer('tls'));
        const proxy = kept(await startTunnelProxy());
        const { seen } = dial(server.url, {
            proxy: { url: proxy.url },
            tls: { ca: TLS.cert, cert: '', key: '', passphrase: '' },
        });

        await opened(seen);
    });

    it('goes over a websocket through it too', async () => {
        const server = kept(await startStompServer('ws'));
        const proxy = kept(await startTunnelProxy());
        const { seen } = dial(server.url, { proxy: { url: proxy.url } });

        await opened(seen);

        expect(proxy.targets).toEqual([`127.0.0.1:${String(server.port)}`]);
    });

    it('tells what a proxy that turns the tunnel down answered', async () => {
        const proxy = kept(await startRefusingProxy());
        const { seen } = dial('stomp://example.invalid:61613', { proxy: { url: proxy.url } });

        await closedWith(seen, 1006);

        expect(seen.errors[0]).toBeInstanceOf(ProxyDialError);
    });

    it('refuses a proxy it cannot speak to before dialling', () => {
        expect(() => dial('stomp://127.0.0.1:1', { proxy: { url: 'ftp://proxy' } })).toThrow(
            'not supported',
        );
    });
});

describe('giving a line up', () => {
    it.each(CARRIERS)('drops an attempt in flight over %s, with no error', async (carrier) => {
        const server = kept(await startSilentServer());
        const schemes = { tcp: 'stomps', tls: 'stomps', ws: 'ws', wss: 'wss' };
        const { line, seen } = dial(`${schemes[carrier]}://127.0.0.1:${String(server.port)}`);

        await waitFor(() => {
            expect(server.reached()).toBe(1);
        });
        line.drop();

        await expect.poll(() => server.held()).toBe(0);
        await waitFor(() => {
            expect(seen.closes).toHaveLength(1);
        });

        expect(seen.errors).toEqual([]);
    });

    it('closes one still being dialled', async () => {
        const server = kept(await startSilentServer());
        const { line, seen } = dial(`stomps://127.0.0.1:${String(server.port)}`);

        line.close();
        await closedWith(seen, 1006);
    });

    it('drops a websocket that is already open', async () => {
        const server = kept(await startStompServer('ws'));
        const { line, seen } = dial(server.url);

        await opened(seen);
        line.drop();
        await closedWith(seen, 1006);
    });

    it('lets go of a tunnel that arrives after it was given up on', async () => {
        const server = kept(await startStompServer('tcp'));
        const proxy = kept(await startSocksProxy());
        const { line, seen } = dial(server.url, { proxy: { url: proxy.url } });

        line.drop();

        await waitFor(() => {
            expect(proxy.targets).toHaveLength(1);
            expect(seen.closes).toEqual([1006]);
        });
        await waitFor(() => {
            expect(server.gone()).toBe(server.peers.length);
        });

        expect(seen.opened).toBe(0);
    });

    it.each(['tcp', 'ws'] as const)('says nothing once disposed, over %s', async (carrier) => {
        const server = kept(await startStompServer(carrier));
        const { line, seen } = dial(server.url);

        await opened(seen);
        line.dispose();

        await waitFor(() => {
            expect(server.gone()).toBe(1);
        });

        expect(seen.closes).toEqual([]);
        expect(seen.errors).toEqual([]);
    });
});
