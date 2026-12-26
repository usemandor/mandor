import http from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';

import { signAwsV4 } from '../../src/auth/sign-aws-v4.js';
import { sendRequest } from '../../src/send/send-request.js';
import type { SyncRequest } from '../../src/request/sync-request.js';
import { startConnectProxy } from '../support/connect-proxy.js';
import { startH2Server } from '../support/h2-server.js';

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

/** What the server read of a POST of `hola` carrying those lines, over the protocol asked. */
async function readOf(
    headers: SyncRequest['headers'],
    more: Partial<SyncRequest> = {},
): Promise<{ version: string; headers: Record<string, string>; body: string }> {
    const server = await startH2Server({ allowHTTP1: true });

    closers.push(() => server.close());

    const response = await sendRequest(
        {
            ...request(`${server.origin}/said`),
            method: 'POST',
            headers,
            body: Buffer.from('hola'),
            ...more,
        },
        new AbortController().signal,
    );

    if (response.body.kind !== 'inline') {
        throw new Error('the echo did not fit in memory');
    }

    return JSON.parse(Buffer.from(response.body.bytes).toString()) as Awaited<
        ReturnType<typeof readOf>
    >;
}

describe('the lines that describe the connection, as another tool writes them', () => {
    it.each([
        ['Expect', '100-continue'],
        ['Keep-Alive', 'timeout=5'],
        ['Transfer-Encoding', 'chunked'],
        ['Upgrade', 'websocket'],
        ['Content-Length', ''],
        ['Content-Length', '9'],
        ['content-length', '2'],
    ])('sends the request that carries %s: "%s"', async (name, value) => {
        const read = await readOf([[name, value]], { httpVersion: 'http1' });

        expect(read.body).toBe('hola');
        expect(read.headers['content-length']).toBe('4');
        expect(read.headers['expect']).toBeUndefined();
        expect(read.headers['upgrade']).toBeUndefined();
        expect(read.headers['transfer-encoding']).toBeUndefined();
    });

    it('sends over HTTP/1.1 the lines the client takes as written', async () => {
        const read = await readOf(
            [
                ['TE', 'gzip'],
                ['Proxy-Connection', 'keep-alive'],
                ['HTTP2-Settings', 'AAMAAABk'],
            ],
            { httpVersion: 'http1' },
        );

        expect(read.headers).toMatchObject({
            te: 'gzip',
            'proxy-connection': 'keep-alive',
            'http2-settings': 'AAMAAABk',
        });
    });

    it.each([
        ['TE', 'gzip'],
        ['Proxy-Connection', 'keep-alive'],
        ['HTTP2-Settings', 'AAMAAABk'],
    ])('sends over HTTP/2 without %s, which it has no place for', async (name, value) => {
        const read = await readOf([
            [name, value],
            ['X-Kept', '1'],
        ]);

        expect(read).toMatchObject({ version: '2.0', body: 'hola', headers: { 'x-kept': '1' } });
        expect(read.headers[name.toLowerCase()]).toBeUndefined();
    });

    it('signs for AWS the length that leaves, not the one that was typed', async () => {
        const read = await readOf([['Content-Length', '9']], {
            auth: { scheme: 'awsv4', accessKeyId: 'AK', secretAccessKey: 'SK' },
        });
        const signed = signAwsV4(
            {
                ...request(`https://${String(read.headers[':authority'])}/said`),
                method: 'POST',
                headers: [['Content-Length', '4']],
                body: Buffer.from('hola'),
            },
            { accessKeyId: 'AK', secretAccessKey: 'SK' },
            dateOf(String(read.headers['x-amz-date'])),
        );

        expect(read.headers['authorization']).toBe(signed.headers.at(-1)?.[1]);
    });
});

/** The instant an `x-amz-date` names. */
function dateOf(amzDate: string): Date {
    return new Date(
        amzDate.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, '$1-$2-$3T$4:$5:$6Z'),
    );
}
