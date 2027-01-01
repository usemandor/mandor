import { describe, expect, it } from 'vitest';

import { serverAnswerOf } from '../../src/client/server-answer.js';
import { socketFailureReasonOf } from '../../src/client/socket-failure-reason.js';
import { UnsendableValueError } from '../../src/client/unsendable-value-error.js';
import { WsClientError } from '../../src/client/ws-client-error.js';
import { StompProtocolError } from '../../src/stomp/stomp-protocol-error.js';
import { SocketUrlError } from '../../src/url/socket-url-error.js';
import { accepting, stompBench } from '../support/stomp-bench.js';

const { broker, watch, opened } = stompBench();

describe.each(['tcp', 'ws'] as const)('connecting over %s', (carrier) => {
    it.each(['1.0', '1.1', '1.2'])(
        'is open on a CONNECTED of %s, and says goodbye',
        async (version) => {
            const server = await broker(accepting(version), carrier);
            const { client, states, closes, closed } = await opened(server.url);

            client.close();
            await closed();

            expect(server.frames[0]).toMatch(
                /^CONNECT\naccept-version:1\.0,1\.1,1\.2\nhost:127\.0\.0\.1\n/u,
            );
            expect(server.frames[1]).toMatch(/^DISCONNECT\nreceipt:.+\n\n$/u);
            expect(states).toEqual(['connecting', 'open', 'closing', 'closed']);
            expect(closes).toEqual([{ code: 1000, reason: '' }]);
        },
    );
});

describe('the greeting', () => {
    it('offers the STOMP subprotocols over a websocket, and none a header writes', async () => {
        const server = await broker(accepting(), 'ws');

        await opened(server.url, {
            headers: { 'Sec-WebSocket-Protocol': 'mine', 'x-token': 't' },
        });

        expect(server.upgrades[0]?.['sec-websocket-protocol']).toBe(
            'v12.stomp,v11.stomp,v10.stomp',
        );
        expect(server.upgrades[0]?.['x-token']).toBe('t');
    });

    it('is not open until CONNECTED, and fails a CONNECT nobody answers', async () => {
        const server = await broker(() => undefined);
        const { client, errors, closes, states, closed } = watch(server.url, {
            handshakeTimeoutMs: 100,
        });

        client.open();
        await closed();

        expect(states).toEqual(['connecting', 'error', 'closed']);
        expect(socketFailureReasonOf(errors[0])).toBe('timeout');
        expect(closes[0]?.code).toBe(1006);
        expect(server.frames).toHaveLength(1);
    });

    it('fails when the server hangs up without a word', async () => {
        const server = await broker((_frame, peer) => {
            peer.hangUp();
        });
        const { client, errors, states, closed } = watch(server.url);

        client.open();
        await closed();

        expect(states).toEqual(['connecting', 'error', 'closed']);
        expect(errors).toHaveLength(1);
        expect(errors[0]?.message).toContain('before CONNECTED');
        expect(socketFailureReasonOf(errors[0])).toBe('unanswered');
        expect(serverAnswerOf(errors[0])).toBeUndefined();
    });

    it.each([
        ['another protocol answering', 'SSH-2.0-OpenSSH\r\n'],
        ['its own CONNECT sent back', 'CONNECT\nhost:a\n\n\0'],
    ])('says no broker is there on %s', async (_case, answer) => {
        const server = await broker((_frame, peer) => {
            peer.write(answer);
        });
        const { client, errors, closed } = watch(server.url);

        client.open();
        await closed();

        expect(socketFailureReasonOf(errors[0])).toBe('foreign');
    });

    it.each([
        ['another protocol answering', 'SSH-2.0-OpenSSH\r\n'],
        ['a version nobody offered', 'CONNECTED\nversion:2.0\n\n\0'],
        ['a frame before CONNECTED', 'MESSAGE\n\n\0'],
        ['a CONNECTED it cannot read', 'CONNECTED\nversion\n\n\0'],
    ])('fails on %s', async (_case, answer) => {
        const server = await broker((_frame, peer) => {
            peer.write(answer);
        });
        const { client, errors, closed } = watch(server.url);

        client.open();
        await closed();

        expect(errors).toHaveLength(1);
        expect(errors[0]).toBeInstanceOf(StompProtocolError);
        // What this side says is wrong with it is not something the server answered.
        expect(serverAnswerOf(errors[0])).toBeUndefined();
    });

    it('stops reading at a frame past the limit', async () => {
        const server = await broker((_frame, peer) => {
            peer.write(`CONNECTED\nserver:${'x'.repeat(100)}`);
        });
        const { client, errors, closed } = watch(server.url, { maximumPayloadBytes: 64 });

        client.open();
        await closed();

        expect(socketFailureReasonOf(errors[0])).toBe('too-large');
    });
});

describe('what cannot be dialled', () => {
    it('is thrown for an address of another scheme or with no host', () => {
        for (const url of ['http://broker', 'stomp:///queue']) {
            expect(() => {
                watch(url).client.open();
            }).toThrow(SocketUrlError);
        }
    });

    it('is thrown for a value the CONNECT cannot carry, before anything is dialled', async () => {
        const server = await broker();
        const { client, states } = watch(server.url, { greeting: { login: 'a\nb' } });

        expect(() => {
            client.open();
        }).toThrow(UnsendableValueError);
        expect(states).toEqual(['connecting', 'closed']);
        expect(server.peers).toEqual([]);
    });

    it('refuses to open twice', async () => {
        const server = await broker();
        const { client } = await opened(server.url);

        expect(() => {
            client.open();
        }).toThrow(WsClientError);
    });
});
