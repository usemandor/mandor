import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net, { type AddressInfo, type Server } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import type { SyncRequest } from '../../src/request/sync-request.js';
import { sendRequest } from '../../src/send/send-request.js';
import { SyncSendError } from '../../src/send/sync-send-error.js';

function pem(name: string): string {
    return readFileSync(new URL(`../support/tls/${name}`, import.meta.url), 'utf8');
}

const PAIR = { cert: pem('cert.pem'), key: pem('key.pem') };

let server: Server | undefined;

afterEach(async () => {
    await new Promise((resolve) => server?.close(resolve));
    server = undefined;
});

async function originOf(listener: Server): Promise<string> {
    server = listener;
    await new Promise<void>((resolve) => {
        listener.listen(0, '127.0.0.1', resolve);
    });

    return `https://127.0.0.1:${String((listener.address() as AddressInfo).port)}/`;
}

function secureServer(options: https.ServerOptions = {}): Server {
    return https.createServer({ ...PAIR, ...options }, (_request, response) => response.end('ok'));
}

async function failureOf(url: string, tls: SyncRequest['tls']): Promise<SyncSendError> {
    const request: SyncRequest = {
        method: 'GET',
        url,
        headers: [],
        spill: {
            open: () => Promise.reject(new Error('the spill must not open')),
            thresholdBytes: 1 << 20,
        },
        timeouts: { connectMs: 2_000, totalMs: 5_000 },
        tls,
        redirects: { follow: true, max: 5 },
    };
    const error = await sendRequest(request, new AbortController().signal).catch(
        (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(SyncSendError);

    return error as SyncSendError;
}

describe('why a TLS handshake failed', () => {
    it('says a port that speaks plain HTTP speaks no TLS, and keeps what Node said', async () => {
        const url = await originOf(http.createServer());
        const error = await failureOf(url, { verify: false });

        expect(error.reason).toBe('tls-plain');
        expect(error.message).toMatch(/wrong.version.number/iu);
    });

    it('says a port that hangs up in the middle of the greeting may speak no TLS', async () => {
        const url = await originOf(
            net.createServer((socket) => {
                socket.once('data', () => socket.end());
            }),
        );
        const error = await failureOf(url, { verify: false });

        expect(error.reason).toBe('tls-cut');
        expect(error.message).toMatch(/^the port may speak no TLS: /);
    });

    it('says the server asks for a client certificate', async () => {
        const url = await originOf(
            secureServer({ requestCert: true, rejectUnauthorized: true, ca: PAIR.cert }),
        );
        const error = await failureOf(url, { verify: false });

        expect(error.reason).toBe('tls-client-required');
    });

    it('says the lowest version asked is above the highest', async () => {
        const url = await originOf(secureServer());
        const error = await failureOf(url, {
            verify: false,
            minVersion: 'TLSv1.3',
            maxVersion: 'TLSv1.2',
        });

        expect(error.reason).toBe('tls-versions');
    });

    it.each<[string, https.ServerOptions, Partial<SyncRequest['tls']>]>([
        ['version', { minVersion: 'TLSv1.3' }, { maxVersion: 'TLSv1.2' }],
        [
            'cipher',
            { ciphers: 'ECDHE-RSA-AES128-GCM-SHA256', maxVersion: 'TLSv1.2' },
            { ciphers: 'ECDHE-RSA-AES256-GCM-SHA384', maxVersion: 'TLSv1.2' },
        ],
    ])('says there is no %s both sides speak', async (_named, offered, asked) => {
        const url = await originOf(secureServer(offered));
        const error = await failureOf(url, { verify: false, ...asked });

        expect(error.reason).toBe('tls-mismatch');
    });

    it('says who signed is not trusted, and how to add it here', async () => {
        const url = await originOf(secureServer());
        const error = await failureOf(url, { verify: true });

        expect(error.reason).toBe('tls-authority');
        expect(error.message).toContain('--cacert');
        expect(error.message).toMatch(/self.signed certificate/u);
        expect(error.message).not.toContain('--use-system-ca');
    });
});
