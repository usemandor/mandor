import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';

import { PacketTrail } from '../../src/client/packet-trail.js';
import { startEchoServer, type EchoServer } from '../support/echo-server.js';
import { startSocketIoServer, type SocketIoServer } from '../support/socketio-server.js';
import { watchSocketIoClient } from '../support/socketio-client-watch.js';
import { waitFor } from '../support/wait-for.js';
import { watchWsClient } from '../support/ws-client-watch.js';

let server: EchoServer | SocketIoServer | undefined;

afterEach(async () => {
    vi.restoreAllMocks();
    await server?.close();
    server = undefined;
});

/** Whoever disposed of a client stopped listening: the connection it told of may be another now. */
describe('a frame lost after its client was disposed of', () => {
    it('is told to nobody over a websocket', async () => {
        server = await startEchoServer();

        const { client, opened } = watchWsClient(server.url);
        const unsent = vi.fn();
        let lose: (() => void) | undefined;

        client.open();
        await opened;
        vi.spyOn(WebSocket.prototype, 'send').mockImplementation((...args: unknown[]) => {
            const done = args.at(-1);

            lose = () => {
                if (typeof done === 'function') {
                    Reflect.apply(done, undefined, [new Error('gone')]);
                }
            };
        });
        client.send('hola', { unsent });
        client.dispose();
        lose?.();

        expect(lose).toBeDefined();
        expect(unsent).not.toHaveBeenCalled();
    });

    it('is told to nobody over Socket.IO', async () => {
        server = await startSocketIoServer();

        const { client } = watchSocketIoClient(server.url);
        const follow = vi.spyOn(PacketTrail.prototype, 'follow');
        const unsent = vi.fn();

        client.open();
        await waitFor(() => {
            expect(client.state).toBe('open');
        });
        client.send('hola', { event: 'greet', unsent });
        client.dispose();
        follow.mock.lastCall?.[1]();

        expect(follow).toHaveBeenCalledTimes(1);
        expect(unsent).not.toHaveBeenCalled();
    });
});

describe('what the line of a websocket has brought', () => {
    it('is nothing before there is a line', () => {
        expect(watchWsClient('ws://127.0.0.1:1').client.received()).toBe(0);
    });
});
