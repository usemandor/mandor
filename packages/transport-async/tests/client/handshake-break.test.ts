// The handshakes a websocket turns down without an HTTP refusal: a subprotocol that does not
// match, and an answer that is not a websocket one, as `hear-handshake.ts` notes them.
import { afterEach, describe, expect, it } from 'vitest';

import { serverAnswerOf } from '../../src/client/server-answer.js';
import { socketFailureReasonOf } from '../../src/client/socket-failure-reason.js';
import { dialMqtt } from '../../src/mqtt/mqtt-dial.js';
import {
    startMailServer,
    startUpgradingServer,
    type HandshakeServer,
} from '../support/handshake-servers.js';
import { waitFor } from '../support/wait-for.js';
import { watchWsClient } from '../support/ws-client-watch.js';

describe('a websocket handshake that fails without a refusal', () => {
    const open: HandshakeServer[] = [];

    afterEach(async () => {
        await Promise.all(open.splice(0).map((server) => server.close()));
    });

    async function failed(
        starting: Promise<HandshakeServer>,
        subprotocols: string[] = [],
    ): Promise<{ reason: string; answer: string | undefined }> {
        const server = await starting;

        open.push(server);

        const watched = watchWsClient(server.url, { subprotocols });

        watched.client.open();
        await waitFor(() => {
            expect(watched.errors).toHaveLength(1);
        });

        const [error] = watched.errors;

        return { reason: socketFailureReasonOf(error), answer: serverAnswerOf(error) };
    }

    it('tells what was asked when the server chose no subprotocol', async () => {
        expect(await failed(startUpgradingServer(), ['chat', 'chat.v2'])).toEqual({
            reason: 'subprotocol',
            answer: 'HTTP 101 Switching Protocols\n> Sec-WebSocket-Protocol: chat, chat.v2\n< Sec-WebSocket-Protocol: —',
        });
    });

    it('tells what was asked and what came back when the server chose another', async () => {
        const server = startUpgradingServer({ 'Sec-WebSocket-Protocol': 'soap' });

        expect(await failed(server, ['chat'])).toEqual({
            reason: 'subprotocol',
            answer: 'HTTP 101 Switching Protocols\n> Sec-WebSocket-Protocol: chat\n< Sec-WebSocket-Protocol: soap',
        });
    });

    it('tells the subprotocol a server chose when none was asked', async () => {
        const server = startUpgradingServer({ 'Sec-WebSocket-Protocol': 'soap' });

        expect(await failed(server)).toEqual({
            reason: 'subprotocol',
            answer: 'HTTP 101 Switching Protocols\n> Sec-WebSocket-Protocol: —\n< Sec-WebSocket-Protocol: soap',
        });
    });

    it('tells it the same for the websocket that carries MQTT', async () => {
        const server = await startUpgradingServer();

        open.push(server);

        const dial = dialMqtt(new URL(server.url), {}, new AbortController().signal);
        const error: unknown = await dial.then(
            () => undefined,
            (refusal: unknown) => refusal,
        );

        expect(socketFailureReasonOf(error)).toBe('subprotocol');
        expect(serverAnswerOf(error)).toBe(
            'HTTP 101 Switching Protocols\n> Sec-WebSocket-Protocol: mqtt\n< Sec-WebSocket-Protocol: —',
        );
    });

    it('names an answer that is not HTTP as not a websocket one', async () => {
        expect((await failed(startMailServer())).reason).toBe('not-websocket');
    });

    it('names a wrong accept key as not a websocket answer', async () => {
        const server = startUpgradingServer({ 'Sec-WebSocket-Accept': 'bm90IGl0' });

        expect((await failed(server)).reason).toBe('not-websocket');
    });

    it('names an upgrade to something else as not a websocket answer', async () => {
        const server = startUpgradingServer({ Upgrade: 'h2c' });

        expect((await failed(server)).reason).toBe('not-websocket');
    });

    it('names an extension nobody asked for as a break of the protocol', async () => {
        const server = startUpgradingServer({ 'Sec-WebSocket-Extensions': 'x-squeeze' });

        expect(await failed(server)).toEqual({
            reason: 'protocol',
            answer: 'Server indicated an extension that was not requested',
        });
    });
});
