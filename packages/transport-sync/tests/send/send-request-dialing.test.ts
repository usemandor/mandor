import dns from 'node:dns';
import http from 'node:http';
import net from 'node:net';
import { once } from 'node:events';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncSendError } from '../../src/send/sync-send-error.js';
import { sendRequest } from '../../src/send/send-request.js';
import type { SyncRequest } from '../../src/request/sync-request.js';

/** A peer that takes the connection and never says a word: no TLS hello, no CONNECT answer. */
type SilentPeer = { port: number; reached: Promise<void>; close: () => Promise<void> };

let peer: SilentPeer | undefined;

afterEach(async () => {
    await peer?.close();
    peer = undefined;
});

/** A peer that takes the connection, and the next moment resets it when `resets` says so. */
async function startSilentPeer(resets = false): Promise<SilentPeer> {
    const sockets = new Set<net.Socket>();
    const server = net.createServer((socket) => {
        sockets.add(socket);

        if (resets) {
            socket.resetAndDestroy();
        }
    });
    const reached = once(server, 'connection').then(() => undefined);

    server.listen(0, '127.0.0.1');
    await once(server, 'listening');

    return {
        port: (server.address() as net.AddressInfo).port,
        reached,
        close: async () => {
            sockets.forEach((socket) => {
                socket.destroy();
            });
            server.close();
            await once(server, 'close');
        },
    };
}

/** The connect clock is longer than the test may run: only the abort can end these sends. */
function request(url: string, overrides: Partial<SyncRequest> = {}): SyncRequest {
    const base: SyncRequest = {
        method: 'GET',
        url,
        headers: [],
        spill: {
            open: () => Promise.reject(new Error('the spill must not open')),
            thresholdBytes: 1 << 20,
        },
        timeouts: { connectMs: 60_000, totalMs: 120_000 },
        tls: { verify: false },
        redirects: { follow: true, max: 5 },
    };

    return Object.assign(base, overrides);
}

function reasonOf(error: unknown): string {
    expect(error).toBeInstanceOf(SyncSendError);

    return (error as SyncSendError).reason;
}

describe('sendRequest before the socket is up', () => {
    it('stops at once when the person cancels during the handshake', async () => {
        peer = await startSilentPeer();
        const controller = new AbortController();
        const sending = sendRequest(
            request(`https://127.0.0.1:${String(peer.port)}/`),
            controller.signal,
        ).catch((caught: unknown) => caught);

        await peer.reached;
        controller.abort();

        expect(reasonOf(await sending)).toBe('aborted');
    });

    /** Nothing was sent, so nothing was applied: the clock ran out before the request had a socket. */
    it('stops at the total timeout during the handshake, as a connect timeout', async () => {
        peer = await startSilentPeer();
        const error = await sendRequest(
            request(`https://127.0.0.1:${String(peer.port)}/`, {
                timeouts: { connectMs: 60_000, totalMs: 100 },
            }),
            new AbortController().signal,
        ).catch((caught: unknown) => caught);

        expect(reasonOf(error)).toBe('timeout-connect');
    });

    it('stops at the total timeout while the proxy never answers the tunnel, as a connect timeout', async () => {
        peer = await startSilentPeer();
        const error = await sendRequest(
            request('https://example.test/', {
                proxy: { url: `http://127.0.0.1:${String(peer.port)}` },
                timeouts: { connectMs: 60_000, totalMs: 100 },
            }),
            new AbortController().signal,
        ).catch((caught: unknown) => caught);

        expect(reasonOf(error)).toBe('timeout-connect');
    });

    /** A proxy script of the system that never answers would hold the send with no way out. */
    it('stops at once when the person cancels while the network of the url is worked out', async () => {
        const controller = new AbortController();
        let asked = (): void => undefined;
        const dialing = new Promise<void>((resolve) => {
            asked = resolve;
        });
        const sending = sendRequest(
            request('https://example.test/', {
                dial: () => {
                    asked();

                    return new Promise(() => undefined);
                },
            }),
            controller.signal,
        ).catch((caught: unknown) => caught);

        await dialing;
        controller.abort();

        expect(reasonOf(await sending)).toBe('aborted');
    });

    it('stops at the total timeout while the network of the url is worked out, as a connect timeout', async () => {
        const error = await sendRequest(
            request('https://example.test/', {
                dial: () => new Promise(() => undefined),
                timeouts: { connectMs: 60_000, totalMs: 100 },
            }),
            new AbortController().signal,
        ).catch((caught: unknown) => caught);

        expect(reasonOf(error)).toBe('timeout-connect');
    });

    /** A reset before the request had its socket did not cut a send: the server never got one. */
    it('tells a connection reset during the handshake as a server it could not reach', async () => {
        peer = await startSilentPeer(true);
        const error = await sendRequest(
            request(`https://127.0.0.1:${String(peer.port)}/`, { method: 'POST' }),
            new AbortController().signal,
        ).catch((caught: unknown) => caught);

        expect(reasonOf(error)).toBe('unreachable');
    });
});

describe('sendRequest to a name of this machine', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    /** The system of Windows knows no name under `.localhost`: the resolver here knows none. */
    it('reaches a server that listens on IPv4 alone, asking no resolver', async () => {
        const server = http.createServer((incoming, response) => {
            response.end(incoming.headers.host);
        });

        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        vi.spyOn(dns, 'lookup').mockImplementation(() => {
            throw new Error('a resolver was asked');
        });

        const host = `api.localhost:${String((server.address() as net.AddressInfo).port)}`;
        const response = await sendRequest(
            request(`http://${host}/`),
            new AbortController().signal,
        );

        server.close();
        server.closeAllConnections();

        expect(response.body).toMatchObject({ kind: 'inline' });
        expect(response.body.kind === 'inline' && Buffer.from(response.body.bytes).toString()).toBe(
            host,
        );
    });
});
