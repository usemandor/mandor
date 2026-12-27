import { afterEach, describe, expect, it } from 'vitest';

import { startEchoServer, type EchoServer } from '../support/echo-server.js';
import { startGraphqlServer, type GraphqlServer } from '../support/graphql-server.js';
import { speakLegacy } from '../support/legacy-graphql-socket.js';
import { startScriptedServer, type ScriptedServer } from '../support/graphql-scripted-server.js';
import { watchGraphqlClient, type GraphqlClientWatch } from '../support/graphql-client-watch.js';
import { waitFor } from '../support/wait-for.js';

let echo: EchoServer | undefined;
let modern: GraphqlServer | undefined;
let scripted: ScriptedServer | undefined;
let watched: GraphqlClientWatch | undefined;

afterEach(async () => {
    watched?.client.dispose();
    await echo?.close();
    await modern?.close();
    await scripted?.close();
    echo = undefined;
    modern = undefined;
    scripted = undefined;
    watched = undefined;
});

function kindsOf(watch: GraphqlClientWatch): (string | undefined)[] {
    return watch.messages.map((message) => message.graphql?.kind);
}

describe('the protocol a GraphQL socket ends up speaking', () => {
    it('speaks the modern protocol to a server that takes it, offering both', async () => {
        modern = await startGraphqlServer();
        const watch = watchGraphqlClient(modern.url);

        watched = watch;
        watch.client.open();
        await waitFor(() => {
            expect(watch.client.state).toBe('open');
        });

        expect(watch.client.operations.start('a', { query: '{ hello }' })).toContain(
            '"type":"subscribe"',
        );
    });

    it.each(['Sec-WebSocket-Protocol', 'sec-websocket-protocol'])(
        'offers its own protocols when a %s header writes another',
        async (name) => {
            echo = await startEchoServer();
            const watch = watchGraphqlClient(echo.url, { headers: { [name]: 'chat' } });

            watched = watch;
            watch.client.open();

            await waitFor(() => {
                expect(echo?.lastHeaders()['sec-websocket-protocol']).toBe(
                    'graphql-transport-ws,graphql-ws',
                );
            });
        },
    );

    it('speaks the old protocol to a server that only has it, and hears its keepalive', async () => {
        scripted = await startScriptedServer('graphql-ws', speakLegacy);
        const watch = watchGraphqlClient(scripted.url);

        watched = watch;
        watch.client.open();
        await waitFor(() => {
            expect(watch.client.state).toBe('open');
        });

        const written = watch.client.operations.start('l1', { query: '{ n }' });

        await waitFor(() => {
            expect(kindsOf(watch)).toEqual(['ack', 'keepalive', 'next', 'next', 'complete']);
        });

        expect(written).toBe('{"type":"start","id":"l1","payload":{"query":"{ n }"}}');
        expect(watch.client.operations.stop('l1')).toBe('{"type":"stop","id":"l1"}');
    });

    /** The old protocol has no ping message: the keepalive beats the line with websocket pings. */
    it('beats the line with websocket pings in the old protocol, which has no ping message', async () => {
        let beats = 0;

        scripted = await startScriptedServer('graphql-ws', (socket) => {
            socket.on('ping', () => {
                beats += 1;
            });
            speakLegacy(socket);
        });

        const watch = watchGraphqlClient(scripted.url, {
            keepalive: { intervalMs: 20, pongTimeoutMs: 1_000 }, // timing-policy: the beat period is the rule under test
        });

        watched = watch;
        watch.client.open();
        await waitFor(() => {
            expect(beats).toBeGreaterThanOrEqual(2);
        });

        expect(scripted.received().filter((frame) => frame.includes('ping'))).toEqual([]);
        expect(watch.closes).toEqual([]);
    });

    it('ends the old protocol with a terminate before the socket closes', async () => {
        scripted = await startScriptedServer('graphql-ws', speakLegacy);
        const watch = watchGraphqlClient(scripted.url);

        watched = watch;
        watch.client.open();
        await waitFor(() => {
            expect(watch.client.state).toBe('open');
        });

        watch.client.close();
        watch.client.close();

        await waitFor(() => {
            expect(watch.closes).toHaveLength(1);
        });

        expect(scripted.received()).toEqual([
            '{"type":"connection_init"}',
            '{"type":"connection_terminate"}',
        ]);
        expect(watch.sent.map((frame) => frame.graphql.kind)).toEqual(['init', 'terminate']);
    });

    /** A graphql-ws server only completes the handshake for the subprotocol it speaks. */
    it('is refused at the handshake by a server that only has the modern protocol when pinned to the old', async () => {
        modern = await startGraphqlServer();
        const watch = watchGraphqlClient(modern.url, { protocol: 'graphql-ws' });

        watched = watch;
        watch.client.open();

        await waitFor(() => {
            expect(watch.states.at(-1)).toBe('closed');
        });

        expect(watch.states).not.toContain('open');
        expect(watch.errors).toHaveLength(1);
    });

    /** A server that takes any subprotocol and then refuses the one it was given says why. */
    it('reports the close a server makes for a subprotocol it does not accept', async () => {
        scripted = await startScriptedServer('graphql-ws', (socket) => {
            socket.close(4406, 'Subprotocol not acceptable');
        });
        const watch = watchGraphqlClient(scripted.url);

        watched = watch;
        watch.client.open();

        await waitFor(() => {
            expect(watch.closes).toEqual([{ code: 4406, reason: 'Subprotocol not acceptable' }]);
        });

        expect(watch.states).toEqual(['connecting', 'closed']);
    });

    it('never opens against a server that only has the old protocol when it is pinned to the modern', async () => {
        scripted = await startScriptedServer('graphql-ws', speakLegacy);
        const watch = watchGraphqlClient(scripted.url, { protocol: 'graphql-transport-ws' });

        watched = watch;
        watch.client.open();

        await waitFor(() => {
            expect(watch.states.at(-1)).toBe('closed');
        });

        expect(watch.states).toContain('error');
        expect(watch.states).not.toContain('open');
        expect(watch.errors).toHaveLength(1);
    });
});

describe('what a GraphQL socket makes of traffic that is not a frame of its protocol', () => {
    /** Nothing blocks a person who is reading a server: what it said arrives as it came. */
    it('lets text that is not a frame, and bytes, through as they came', async () => {
        scripted = await startScriptedServer('graphql-transport-ws', (socket) => {
            socket.on('message', () => {
                socket.send('{"type":"connection_ack"}');
                socket.send('this is not a frame');
                socket.send(Uint8Array.of(1, 2, 3));
            });
        });
        const watch = watchGraphqlClient(scripted.url);

        watched = watch;
        watch.client.open();

        await waitFor(() => {
            expect(watch.messages).toHaveLength(3);
        });

        expect(watch.messages[1]).toEqual({ kind: 'text', data: 'this is not a frame' });
        expect(watch.messages[2]).toEqual({ kind: 'binary', data: Uint8Array.of(1, 2, 3) });
        expect(watch.client.state).toBe('open');
    });
});
