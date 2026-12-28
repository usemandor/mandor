import { createPrivateKey, generateKeyPairSync } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import net, { type AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { SyncRequest } from '../../src/request/sync-request.js';
import { sendRequest } from '../../src/send/send-request.js';
import { SyncSendError } from '../../src/send/sync-send-error.js';

const PAIR = new URL('../support/tls/', import.meta.url);
const CERT = await readFile(new URL('cert.pem', PAIR), 'utf8');
const KEY = await readFile(new URL('key.pem', PAIR), 'utf8');
const PFX = new Uint8Array(await readFile(new URL('client.p12', PAIR)));
const LOCKED_KEY = createPrivateKey(KEY).export({
    type: 'pkcs8',
    format: 'pem',
    cipher: 'aes-256-cbc',
    passphrase: 'right',
});
const OTHER_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({
    type: 'pkcs8',
    format: 'pem',
});

type Settings = Partial<SyncRequest['tls']>;

const UNUSABLE: [string, Settings, string][] = [
    ['a cipher list that names no cipher', { ciphers: 'NADA' }, 'tls-ciphers'],
    ['a certificate that is no PEM', { clientCert: { cert: 'hi', key: KEY } }, 'tls-client-cert'],
    [
        'the key of another certificate',
        { clientCert: { cert: CERT, key: OTHER_KEY } },
        'tls-client-cert',
    ],
    ['a damaged bundle', { clientCert: { pfx: new Uint8Array([1, 2, 3]) } }, 'tls-client-cert'],
    [
        'a bundle with another passphrase',
        { clientCert: { pfx: PFX, passphrase: 'no' } },
        'tls-passphrase',
    ],
    [
        'a locked key with no passphrase',
        { clientCert: { cert: CERT, key: LOCKED_KEY } },
        'tls-passphrase',
    ],
];

/** A port that only counts who knocks: target, HTTP proxy and SOCKS proxy at once. */
let server: net.Server;
let port: number;
let knocks: number;

beforeEach(async () => {
    knocks = 0;
    server = net.createServer((socket) => {
        knocks += 1;
        socket.destroy();
    });
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    ({ port } = server.address() as AddressInfo);
});

afterEach(async () => {
    await new Promise((resolve) => {
        server.close(resolve);
    });
});

function send(scheme: string, proxy: string | undefined, tls: Settings) {
    return sendRequest(
        {
            method: 'GET',
            url: `${scheme}://127.0.0.1:${String(port)}/`,
            headers: [],
            spill: {
                open: () => Promise.reject(new Error('the spill must not open')),
                thresholdBytes: 1 << 20,
            },
            timeouts: { connectMs: 2_000, totalMs: 5_000 },
            tls: { verify: false, ...tls },
            redirects: { follow: true, max: 5 },
            ...(proxy === undefined
                ? {}
                : { proxy: { url: `${proxy}://127.0.0.1:${String(port)}` } }),
        },
        new AbortController().signal,
    );
}

describe.each([
    ['direct', undefined],
    ['through an HTTP proxy', 'http'],
    ['through a SOCKS proxy', 'socks5'],
])('sendRequest with TLS settings no handshake can start with, %s', (_route, proxy) => {
    it.each(UNUSABLE)('refuses %s by name, before dialing', async (_case, tls, reason) => {
        await expect(send('https', proxy, tls)).rejects.toMatchObject({ reason });
        expect(knocks).toBe(0);
    });
});

describe('sendRequest over plain HTTP with TLS settings it never uses', () => {
    it('dials all the same', async () => {
        await expect(send('http', undefined, { ciphers: 'NADA' })).rejects.toThrow(SyncSendError);
        expect(knocks).toBe(1);
    });
});
