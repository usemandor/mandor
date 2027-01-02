import { readFileSync } from 'node:fs';

import { ServerCredentials } from '@grpc/grpc-js';
import { describe, expect, it, vi } from 'vitest';

import { ChannelOpenError } from '../../src/channel/channel-open-error.js';
import type { ChannelOpenOptions } from '../../src/channel/channel-open-options.js';
import type { ChannelState } from '../../src/channel/channel-state.js';
import { openGrpcChannel } from '../../src/channel/open-grpc-channel.js';
import { GrpcUrlError } from '../../src/network/grpc-url-error.js';
import { startProxy } from '../support/connect-proxy.js';
import { ECHOING } from '../support/echo-handlers.js';
import { startEchoServer } from '../support/echo-server.js';
import { startSilentServer, startTcpServer } from '../support/raw-server.js';
import { messagesOf, runCall } from '../support/run-call.js';
import { openTestChannel } from '../support/run-channel.js';
import { started } from '../support/started.js';

function read(name: string): Buffer {
    return readFileSync(new URL(`../support/tls/${name}`, import.meta.url));
}

const CERT = read('cert.pem');
const PAIR = { private_key: read('key.pem'), cert_chain: CERT };
const ca = CERT.toString();

async function secureUrl(asksForCertificate = false) {
    const credentials = ServerCredentials.createSsl(
        asksForCertificate ? CERT : null,
        [PAIR],
        asksForCertificate,
    );
    const server = await started(startEchoServer(ECHOING, { credentials }));

    return `grpcs://localhost:${String(server.port)}`;
}

/** What the opening was refused with, and what it told on the way. */
async function refusalOf(options: ChannelOpenOptions) {
    const states: ChannelState[] = [];
    const refusal: unknown = await openGrpcChannel(options, (state) => {
        states.push(state);
    }).then(
        () => undefined,
        (error: unknown) => error,
    );

    return { refusal, states };
}

/** The end of a call of its own to the same place. */
function callEnd(options: ChannelOpenOptions) {
    const run = runCall('Unary', options);

    run.call.send('{}');

    return run.end;
}

type Route = () => Promise<ChannelOpenOptions>;

const ROUTES: [string, string, Route][] = [
    ['nothing listening', 'refused', () => Promise.resolve({ url: 'grpc://127.0.0.1:1' })],
    [
        'a name nobody knows',
        'unresolved',
        () => Promise.resolve({ url: 'grpc://nobody.invalid:1' }),
    ],
    [
        'a server that never speaks',
        'connect-timeout',
        async () => ({ url: (await started(startSilentServer())).url, connectTimeoutMs: 300 }),
    ],
    [
        'a server that is not HTTP/2',
        'no-http2',
        async () => {
            const server = await started(
                startTcpServer((socket) => {
                    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
                }),
            );

            return { url: server.url };
        },
    ],
    [
        'a certificate nobody signed',
        'untrusted-certificate',
        async () => ({ url: await secureUrl() }),
    ],
    [
        'a server that asks for a certificate',
        'client-certificate-required',
        async () => ({ url: await secureUrl(true), tls: { ca } }),
    ],
    [
        'a proxy that asks who it is',
        'proxy-auth',
        async () => ({
            url: 'grpc://127.0.0.1:1',
            proxy: { url: (await started(startProxy(407))).url },
        }),
    ],
];

/** Of `open-channel.ts` and `connect-link.ts`, by way of the public entry. */
describe('opening a channel', () => {
    it('resolves over HTTP/2, says it is open and takes a call', async () => {
        const server = await started(startEchoServer(ECHOING));
        const { states, run } = await openTestChannel({ url: server.url });

        expect(states).toEqual([{ kind: 'open' }]);

        const unary = run('Unary');

        unary.call.send('{"text":"hi"}');

        expect(await unary.end).toMatchObject({ code: 0, source: 'server' });
        expect(messagesOf(unary.reports)).toEqual([{ text: 'hi' }]);
    });

    it('opens over TLS with the authority the request names', async () => {
        const { states } = await openTestChannel({ url: await secureUrl(), tls: { ca } });

        expect(states).toEqual([{ kind: 'open' }]);
    });

    it.each(ROUTES)(
        'refuses %s with the failure and the words of a call',
        async (_name, failure, route) => {
            const options = await route();
            const ended = await callEnd(options);
            const { refusal, states } = await refusalOf(options);

            expect(ended.failure).toBe(failure);
            expect(refusal).toBeInstanceOf(ChannelOpenError);
            expect(refusal).toMatchObject({
                message: ended.message,
                end: { code: ended.code, failure, source: 'client' },
            });
            expect(states).toEqual([]);
        },
    );

    it('refuses what cannot be used before touching the network', async () => {
        const { refusal } = await refusalOf({ url: 'localhost:1' });

        expect(refusal).toBeInstanceOf(GrpcUrlError);
    });

    it('waits as long as it takes when told no limit, and gives up when told to', async () => {
        const server = await started(startSilentServer());
        const giveUp = new AbortController();
        const opening = refusalOf({ url: server.url, connectTimeoutMs: 0, signal: giveUp.signal });

        await vi.waitFor(() => {
            expect(server.closed()).toEqual([false]);
        });
        giveUp.abort();

        expect((await opening).refusal).toMatchObject({
            end: { code: 1, message: 'Cancelled on client' },
        });
        await vi.waitFor(() => {
            expect(server.closed()).toEqual([true]);
        });
    });

    it('dials nothing when given up before it starts', async () => {
        const server = await started(startSilentServer());
        const { refusal } = await refusalOf({ url: server.url, signal: AbortSignal.abort() });

        expect(refusal).toMatchObject({ end: { code: 1 } });
        expect(server.closed()).toEqual([]);
    });

    it('leaves no socket behind when the time runs out', async () => {
        const server = await started(startSilentServer());

        await refusalOf({ url: server.url, connectTimeoutMs: 200 });

        await vi.waitFor(() => {
            expect(server.closed()).toEqual([true]);
        });
    });
});
