// Why a Socket.IO socket was not let in: `engine-refusals.ts`, `xhr-answer-text.ts` and
// `socketio-refused-error.ts`, in both versions of the protocol.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { serverAnswerOf } from '../../src/client/server-answer.js';
import { socketFailureReasonOf } from '../../src/client/socket-failure-reason.js';
import type { SocketIoClientOptions } from '../../src/client/socketio-client.js';
import type { SocketIoVersion } from '../../src/client/socketio-version.js';
import { DEEP_JSON } from '../support/deep-json.js';
import type { Closable } from '../support/network-servers.js';
import { rawEngineClients } from '../support/raw-engine-client.js';
import { startRawEngineServer } from '../support/raw-engine-server.js';
import { startRefusingServer } from '../support/refusing-server.js';
import { watchSocketIoClient } from '../support/socketio-client-watch.js';

const opened: Closable[] = [];
const connected = rawEngineClients();

afterEach(async () => {
    await Promise.all(opened.splice(0).map((server) => server.close()));
});

async function refusing(status: number, body: string): Promise<string> {
    const server = await startRefusingServer({ status, body });

    opened.push(server);

    return server.url;
}

/** The first error of a client that was not let in. */
async function errorOf(url: string, options: SocketIoClientOptions): Promise<Error> {
    const { client, seen } = watchSocketIoClient(url, options);

    client.open();
    await vi.waitFor(() => {
        expect(seen.closed).toHaveLength(1);
    });
    client.dispose();

    const [error = new Error('no error')] = seen.errors;

    return error;
}

describe.each<SocketIoVersion>(['v4', 'v2'])(
    'a %s socket the server does not let in',
    (version) => {
        it.each(['websocket-only', undefined] as const)(
            'tells the status and the body over %s',
            async (engineTransport) => {
                const url = await refusing(401, 'token vencido');

                const error = await errorOf(url, { version, engineTransport });

                expect(socketFailureReasonOf(error)).toBe('rejected');
                expect(serverAnswerOf(error)).toMatch(/^HTTP 401[\s\S]*\ntoken vencido$/u);
            },
        );

        it('says that what answers is not Socket.IO', async () => {
            const url = await refusing(200, '<!doctype html><title>hola</title>');

            const error = await errorOf(url, { version });

            expect(socketFailureReasonOf(error)).toBe('foreign');
        });

        it('refuses a header it cannot send, naming it', () => {
            const { client } = watchSocketIoClient('http://127.0.0.1:9', {
                version,
                headers: { 'X-A': '€' },
            });

            expect(() => {
                client.open();
            }).toThrow(expect.objectContaining({ part: 'header', answer: 'X-A: "€"' }));
        });
    },
);

describe('the words a server refuses a namespace with', () => {
    it.each<[SocketIoVersion, string, string]>([
        ['v4', '44{"message":"token vencido","data":{"code":7}}', 'token vencido\n\n{"code":7}'],
        ['v4', '44{"message":"token vencido"}', 'token vencido'],
        ['v2', '44"no autorizado"', 'no autorizado'],
        ['v2', '44{"code":7}', '{"code":7}'],
        ['v2', '44"parser error"', 'parser error'],
    ])('are told by a %s socket: %s', async (version, packet, answer) => {
        const script = version === 'v4' ? { joined: packet } : { unasked: packet };
        const server = await startRawEngineServer(script);

        opened.push(server);

        const error = await errorOf(server.url, { version, engineTransport: 'websocket-only' });

        expect(socketFailureReasonOf(error)).toBe('rejected');
        expect(serverAnswerOf(error)).toBe(answer);
    });

    it.each<[SocketIoVersion, string]>([
        ['v4', `44{"message":"no","data":${DEEP_JSON}}`],
        ['v2', `44${DEEP_JSON}`],
    ])('are told by a %s socket however deep they nest', async (version, packet) => {
        const script = version === 'v4' ? { joined: packet } : { unasked: packet };
        const server = await startRawEngineServer(script);

        opened.push(server);

        const error = await errorOf(server.url, { version, engineTransport: 'websocket-only' });

        expect(socketFailureReasonOf(error)).toBe('rejected');
        expect(serverAnswerOf(error)).toContain('{"1":{"1":');
    });
});

/** The v2 parser throws on more than it answers for, and nothing of the v2 client catches it. */
describe.each<SocketIoVersion>(['v4', 'v2'])(
    'a packet that is not Socket.IO on a live %s socket',
    (version) => {
        it.each<[string, string | Uint8Array]>([
            ['of no known type', '4garbage'],
            ['with a payload that is no JSON', '42garbage'],
            ['with attachments it does not count', '45'],
            ['an event with no payload', '42'],
            ['the engine itself cannot read', '9'],
            ['of bytes nobody announced', new Uint8Array([4, 1])],
        ])('ends the line saying so: %s', async (_name, packet) => {
            const { server, seen } = await connected(version);

            server.say(packet);

            await vi.waitFor(() => {
                expect(seen.closed).toHaveLength(1);
            });
            expect(socketFailureReasonOf(seen.errors[0])).toBe('foreign');
        });
    },
);
