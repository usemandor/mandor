import http from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';

import { sendRequest } from '../../src/send/send-request.js';
import type { SyncRequest } from '../../src/request/sync-request.js';
import { startConnectProxy } from '../support/connect-proxy.js';

/** Twenty cookies of a kilobyte: a session, its tracking and a long policy add up to this. */
const COOKIES = Array.from({ length: 20 }, (_, index) => `c${String(index)}=${'x'.repeat(1024)}`);

const closers: (() => Promise<unknown>)[] = [];

afterEach(async () => {
    await Promise.all(closers.splice(0).map((close) => close()));
});

function pem(name: string): string {
    return readFileSync(new URL(`../support/tls/${name}`, import.meta.url), 'utf8');
}

function answer(_request: http.IncomingMessage, response: http.ServerResponse): void {
    response.setHeader('set-cookie', COOKIES);
    response.end('ok');
}

async function originOf(server: http.Server, scheme: 'http' | 'https'): Promise<string> {
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    closers.push(
        () =>
            new Promise<void>((resolve) => {
                server.closeAllConnections();
                server.close(() => {
                    resolve();
                });
            }),
    );

    return `${scheme}://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

function request(url: string, proxy?: string): SyncRequest {
    return {
        method: 'GET',
        url,
        headers: [],
        spill: { open: () => Promise.reject(new Error('never')), thresholdBytes: 1 << 20 },
        timeouts: { connectMs: 2_000, totalMs: 5_000 },
        tls: { verify: false },
        redirects: { follow: true, max: 5 },
        ...(proxy === undefined ? {} : { proxy: { url: proxy } }),
    };
}

async function statusOf(sent: SyncRequest): Promise<number> {
    const response = await sendRequest(sent, new AbortController().signal);

    return response.status;
}

describe('a response with more headers than the client library admits by itself', () => {
    it('arrives when the request goes direct', async () => {
        const origin = await originOf(http.createServer(answer), 'http');

        await expect(statusOf(request(`${origin}/`))).resolves.toBe(200);
    });

    it('arrives from a proxy that forwards plain HTTP', async () => {
        const proxy = await originOf(http.createServer(answer), 'http');

        await expect(statusOf(request('http://target.test/', proxy))).resolves.toBe(200);
    });

    it('arrives through a CONNECT tunnel', async () => {
        const origin = await originOf(
            https.createServer({ key: pem('key.pem'), cert: pem('cert.pem') }, answer),
            'https',
        );
        const proxy = await startConnectProxy();

        closers.push(() => proxy.close());

        await expect(statusOf(request(`${origin}/`, proxy.origin))).resolves.toBe(200);
    });
});
