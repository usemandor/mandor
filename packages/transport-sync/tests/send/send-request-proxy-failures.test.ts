import { afterEach, describe, expect, it } from 'vitest';

import type { SyncRequest } from '../../src/request/sync-request.js';
import { sendRequest } from '../../src/send/send-request.js';
import { SyncSendError } from '../../src/send/sync-send-error.js';
import { type ScriptedProxy, startScriptedProxy } from '../support/scripted-proxy.js';

const PLAIN = 'http://nada.test/one';
const SECURE = 'https://nada.test/one';

/** An HTTP answer with no body: what a proxy says to a tunnel, or to a request it forwards. */
function answer(status: string): Buffer {
    return Buffer.from(`HTTP/1.1 ${status}\r\nContent-Length: 0\r\n\r\n`);
}

const ASKS = answer('407 Proxy Authentication Required');
const SOCKS_NO_METHOD = Buffer.from([5, 0xff]);
const SOCKS_WANTS_PASSWORD = Buffer.from([5, 2]);
const SOCKS_WRONG_PASSWORD = Buffer.from([1, 1]);
const SOCKS_GREETED = Buffer.from([5, 0]);
const SOCKS_CANNOT_REACH = Buffer.from([5, 5, 0, 1, 0, 0, 0, 0, 0, 0]);

type Case = {
    named: string;
    scheme: 'http' | 'socks5';
    replies: Buffer[];
    url: string;
    credentials?: string;
    reason: string;
};

const CASES: Case[] = [
    {
        named: 'asks who it is, to a forwarded request',
        scheme: 'http',
        replies: [ASKS],
        url: PLAIN,
        reason: 'proxy-auth',
    },
    {
        named: 'asks who it is, to a tunnel',
        scheme: 'http',
        replies: [ASKS],
        url: SECURE,
        reason: 'proxy-auth',
    },
    {
        named: 'refuses who it is, forwarding',
        scheme: 'http',
        replies: [ASKS],
        url: PLAIN,
        credentials: 'ana:secreto',
        reason: 'proxy-refused',
    },
    {
        named: 'refuses who it is, tunnelling',
        scheme: 'http',
        replies: [ASKS],
        url: SECURE,
        credentials: 'ana:secreto',
        reason: 'proxy-refused',
    },
    {
        named: 'answers 502 to the tunnel',
        scheme: 'http',
        replies: [answer('502 Bad Gateway')],
        url: SECURE,
        reason: 'proxy-failed',
    },
    {
        named: 'hangs up on the tunnel',
        scheme: 'http',
        replies: [],
        url: SECURE,
        reason: 'proxy-failed',
    },
    {
        named: 'answers the tunnel with no HTTP',
        scheme: 'http',
        replies: [Buffer.from('HOLA\r\n\r\n')],
        url: SECURE,
        reason: 'proxy-failed',
    },
    {
        named: 'hangs up on a forwarded request',
        scheme: 'http',
        replies: [],
        url: PLAIN,
        reason: 'proxy-cut',
    },
    {
        named: 'takes no method offered',
        scheme: 'socks5',
        replies: [SOCKS_NO_METHOD],
        url: PLAIN,
        reason: 'proxy-auth',
    },
    {
        named: 'refuses the password',
        scheme: 'socks5',
        replies: [SOCKS_WANTS_PASSWORD, SOCKS_WRONG_PASSWORD],
        url: PLAIN,
        credentials: 'ana:secreto',
        reason: 'proxy-refused',
    },
    {
        named: 'cannot reach the server',
        scheme: 'socks5',
        replies: [SOCKS_GREETED, SOCKS_CANNOT_REACH],
        url: SECURE,
        reason: 'proxy-failed',
    },
];

let proxy: ScriptedProxy | undefined;

afterEach(async () => {
    await proxy?.close();
    proxy = undefined;
});

function request(url: string, proxyUrl: string): SyncRequest {
    return {
        method: 'GET',
        url,
        headers: [],
        spill: {
            open: () => Promise.reject(new Error('the spill must not open')),
            thresholdBytes: 1 << 20,
        },
        timeouts: { connectMs: 2_000, totalMs: 5_000 },
        tls: { verify: false },
        redirects: { follow: true, max: 5 },
        proxy: { url: proxyUrl },
    };
}

async function failureOf(url: string, proxyUrl: string): Promise<SyncSendError> {
    const error = await sendRequest(request(url, proxyUrl), new AbortController().signal).catch(
        (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(SyncSendError);

    return error as SyncSendError;
}

describe('a send the proxy stops', () => {
    it.each(CASES)('says so when the $scheme proxy $named', async (scripted) => {
        proxy = await startScriptedProxy(scripted.replies);
        const credentials = scripted.credentials === undefined ? '' : `${scripted.credentials}@`;

        const error = await failureOf(
            scripted.url,
            `${scripted.scheme}://${credentials}${proxy.address}`,
        );

        expect(error.reason).toBe(scripted.reason);
        expect(error.message).toContain(`proxy ${proxy.address}: `);
        expect(error.message).not.toContain('secreto');
    });

    it.each([PLAIN, SECURE])('names the proxy that is off, to %s', async (url) => {
        const gone = await startScriptedProxy([]);

        await gone.close();

        const error = await failureOf(url, `http://ana:secreto@${gone.address}`);

        expect(error.reason).toBe('proxy-failed');
        expect(error.message).toContain(`proxy ${gone.address}: `);
        expect(error.message).not.toContain('secreto');
    });

    it.each(['http://', 'http://ana:secreto@nada.test:99999', 'socks5://'])(
        'names the proxy address that is no URL: %s',
        async (proxyUrl) => {
            const error = await failureOf(PLAIN, proxyUrl);

            expect(error.reason).toBe('proxy-url');
            expect(error.message).toContain('the proxy URL is not valid');
            expect(error.message).not.toContain('secreto');
        },
    );

    it('names the proxy whose name does not resolve, with the port of its scheme', async () => {
        const error = await failureOf(PLAIN, 'http://nada.invalid');

        expect(error.reason).toBe('proxy-failed');
        expect(error.message).toContain('proxy nada.invalid:80: ');
    });
});
