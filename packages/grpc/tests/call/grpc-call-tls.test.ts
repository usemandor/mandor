import { readFileSync } from 'node:fs';

import { ServerCredentials, type handleUnaryCall } from '@grpc/grpc-js';
import { describe, expect, it } from 'vitest';

import type { Msg } from '../support/echo-contract.js';
import { startEchoServer } from '../support/echo-server.js';
import { startRawServer } from '../support/raw-server.js';
import { startProxy } from '../support/connect-proxy.js';
import { runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

function read(name: string): Buffer {
    return readFileSync(new URL(`../support/tls/${name}`, import.meta.url));
}

const CERT = read('cert.pem');
const KEY = read('key.pem');
const PFX = new Uint8Array(read('client.p12'));
const PAIR = { private_key: KEY, cert_chain: CERT };

const hosts: string[] = [];

const unary: handleUnaryCall<Msg, Msg> = (call, done) => {
    hosts.push(call.getHost());
    done(null, call.request);
};

async function secureServer(asksForCertificate = false) {
    const credentials = ServerCredentials.createSsl(
        asksForCertificate ? CERT : null,
        [PAIR],
        asksForCertificate,
    );
    const server = await started(startEchoServer({ Unary: unary }, { credentials }));

    return { ...server, url: `grpcs://localhost:${String(server.port)}` };
}

async function endOf(url: string, options: Omit<Parameters<typeof runCall>[1], 'url'> = {}) {
    const run = runCall('Unary', { url, ...options });

    run.call.send('{}');

    return run.end;
}

const ca = CERT.toString();

describe('a call over TLS', () => {
    it('trusts the authority the request names, and nothing it cannot verify', async () => {
        const server = await secureServer();

        expect(await endOf(server.url, { tls: { ca } })).toMatchObject({ code: 0 });
        expect(await endOf(server.url)).toMatchObject({
            code: 14,
            source: 'client',
            failure: 'untrusted-certificate',
        });
        expect(await endOf(server.url, { tls: { verify: false } })).toMatchObject({ code: 0 });
    });

    it('presents the certificate of the request, and says when one was asked for', async () => {
        const server = await secureServer(true);
        const key = KEY.toString();

        expect(await endOf(server.url, { tls: { ca, cert: ca, key } })).toMatchObject({
            code: 0,
        });
        expect(await endOf(server.url, { tls: { ca } })).toMatchObject({
            source: 'client',
            failure: 'client-certificate-required',
        });
    });

    it('opens a pfx with its passphrase', async () => {
        const server = await secureServer();
        const tls = { ca, pfx: PFX };

        expect(await endOf(server.url, { tls: { ...tls, passphrase: 'mandor' } })).toMatchObject({
            code: 0,
        });
        expect(() => runCall('Unary', { url: server.url, tls })).toThrow();
    });

    it('sends the authority of the request and checks the certificate against it', async () => {
        const server = await secureServer();
        const url = `grpcs://127.0.0.1:${String(server.port)}`;

        expect(await endOf(url, { tls: { ca }, authority: 'localhost:99' })).toMatchObject({
            code: 0,
        });
        expect(hosts.at(-1)).toBe('localhost:99');
        expect(await endOf(url, { tls: { ca }, authority: 'other.test' })).toMatchObject({
            failure: 'untrusted-certificate',
        });
    });

    it('checks the certificate against an address, with and without a name', async () => {
        const server = await secureServer();
        const proxy = await started(startProxy(undefined, server.port));
        const port = String(server.port);

        expect(await endOf(`grpcs://127.0.0.1:${port}`, { tls: { ca } })).toMatchObject({
            code: 0,
        });
        expect(
            await endOf(`grpcs://10.1.2.3:${port}`, { tls: { ca }, proxy: { url: proxy.url } }),
        ).toMatchObject({ source: 'client', failure: 'untrusted-certificate' });
    });

    it('tells a server without TLS and a TLS port reached without it from silence', async () => {
        const secure = await secureServer();
        const plain = await started(startRawServer(() => undefined));

        expect(await endOf(`grpcs://127.0.0.1:${String(plain.port)}`)).toMatchObject({
            failure: 'server-without-tls',
        });
        expect(await endOf(`grpc://127.0.0.1:${String(secure.port)}`)).toMatchObject({
            failure: 'unanswered',
        });
    });
});
