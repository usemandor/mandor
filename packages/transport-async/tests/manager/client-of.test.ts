import { describe, expect, it } from 'vitest';

import { GraphqlClient } from '../../src/graphql/graphql-client.js';
import { SocketIoClient } from '../../src/client/socketio-client.js';
import type { WsClientState } from '../../src/client/ws-client-state.js';
import { WsClient } from '../../src/client/ws-client.js';
import { SseClient } from '../../src/sse/sse-client.js';
import { MqttClient } from '../../src/mqtt/mqtt-client.js';
import { StompClient } from '../../src/stomp/stomp-client.js';
import { clientOf } from '../../src/manager/client-of.js';
import { startGraphqlServer } from '../support/graphql-server.js';
import { startSocketIoServer } from '../support/socketio-server.js';
import { connectedFrame, startStompServer } from '../support/stomp-server.js';
import { waitFor } from '../support/wait-for.js';

const EVENTS = {
    onState: () => undefined,
    onMessage: () => undefined,
    onClose: () => undefined,
    onError: () => undefined,
};

describe('the client a connection dials with', () => {
    it.each([
        ['websocket', 'ws://localhost:1', WsClient],
        ['socketio', 'http://localhost:1', SocketIoClient],
        ['graphql', 'ws://localhost:1', GraphqlClient],
        ['sse', 'http://localhost:1', SseClient],
        ['mqtt', 'mqtt://localhost:1', MqttClient],
        ['stomp', 'stomp://localhost:1', StompClient],
    ] as const)('gives a %s connection the client of its transport', (transport, url, kind) => {
        const client = clientOf({ connectionId: 'c', transport, url }, EVENTS);

        expect(client).toBeInstanceOf(kind);
        client.dispose();
    });

    /** What the person chose for a GraphQL socket is what its client greets and speaks with. */
    it('gives a graphql connection the protocol, the params and the waits of its request', async () => {
        const server = await startGraphqlServer();
        const states: WsClientState[] = [];
        const client = clientOf(
            {
                connectionId: 'c',
                transport: 'graphql',
                url: server.url,
                graphqlProtocol: 'graphql-transport-ws',
                connectionParams: { token: 'abc' },
                ackTimeoutMs: 2000,
            },
            {
                ...EVENTS,
                onState: (state) => {
                    states.push(state);
                },
            },
        );

        client.open();
        await waitFor(() => {
            expect(states.at(-1)).toBe('open');
        });

        expect(server.params()).toEqual([{ token: 'abc' }]);
        client.dispose();
        await server.close();
    });

    it('gives a stomp connection what its CONNECT says', async () => {
        const server = await startStompServer('tcp', (_frame, peer) => {
            peer.write(connectedFrame());
        });
        const client = clientOf(
            {
                connectionId: 'c',
                transport: 'stomp',
                url: server.url,
                stomp: { login: 'guest', host: '/' },
            },
            EVENTS,
        );

        client.open();
        await waitFor(() => {
            expect(server.frames[0]).toContain('host:/\nlogin:guest\n');
        });
        client.dispose();
        await server.close();
    });

    /** The ceiling of the open request reaches Socket.IO the way it reaches a bare websocket. */
    it('gives a socketio connection the maximum message size of its request', async () => {
        const server = await startSocketIoServer();
        const states: WsClientState[] = [];
        const client = clientOf(
            {
                connectionId: 'c',
                transport: 'socketio',
                url: server.url,
                engineTransport: 'websocket-only',
                maximumMessageSizeBytes: 512,
            },
            {
                ...EVENTS,
                onState: (state) => {
                    states.push(state);
                },
            },
        );

        client.open();
        await waitFor(() => {
            expect(states.at(-1)).toBe('open');
        });
        server.broadcast('big', 'x'.repeat(4096));

        await waitFor(() => {
            expect(states.at(-1)).toBe('closed');
        });
        client.dispose();
        await server.close();
    });
});
