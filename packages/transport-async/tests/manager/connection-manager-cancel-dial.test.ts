import { afterEach, describe, expect, it, vi } from 'vitest';

import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { SocketOpenCancelledError } from '../../src/manager/socket-open-cancelled-error.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { startSilentServer } from '../support/network-servers.js';

type Silent = Awaited<ReturnType<typeof startSilentServer>>;

/** A server that is nobody's: the address is only there for the proxy to be asked to reach. */
const NOWHERE = '127.0.0.1:9';

/**
 * How each way of dialling meets a server that takes the connection and never answers the
 * handshake: the server itself, or the proxy that never opens the tunnel. Socket.IO is held to
 * polling: its default would also try a websocket, and the polling request is the one that hangs
 * on a server that says nothing.
 */
const DIALS: Record<string, (port: number) => OpenConnectionRequest> = {
    graphql: (port) => ({
        connectionId: 'gateway',
        transport: 'graphql',
        url: `ws://127.0.0.1:${String(port)}`,
    }),
    socketio: (port) => ({
        connectionId: 'gateway',
        engineTransport: 'polling-only',
        transport: 'socketio',
        url: `http://127.0.0.1:${String(port)}`,
    }),
    'socketio v2': (port) => ({
        connectionId: 'gateway',
        engineTransport: 'polling-only',
        socketioVersion: 'v2',
        transport: 'socketio',
        url: `http://127.0.0.1:${String(port)}`,
    }),
    'socketio through a proxy': (port) => ({
        connectionId: 'gateway',
        engineTransport: 'polling-only',
        proxy: { url: `http://127.0.0.1:${String(port)}` },
        transport: 'socketio',
        url: `http://${NOWHERE}`,
    }),
    websocket: (port) => ({
        connectionId: 'gateway',
        transport: 'websocket',
        url: `ws://127.0.0.1:${String(port)}`,
    }),
    'websocket through a proxy': (port) => ({
        connectionId: 'gateway',
        proxy: { url: `http://127.0.0.1:${String(port)}` },
        transport: 'websocket',
        url: `ws://${NOWHERE}`,
    }),
};

/**
 * Dials the server, waits until it was reached, and cancels the open the way the button does.
 * What the open ended with is returned as a value, so it is read once the cancel is done.
 */
async function dialAndCancel(
    server: Silent,
    dial: (port: number) => OpenConnectionRequest,
): Promise<{ ended: Promise<unknown>; watched: ManagerWatch }> {
    const watched = watchManager();
    const ended = watched.manager.open(dial(server.port)).then(
        () => undefined,
        (error: unknown) => error,
    );

    await vi.waitFor(() => {
        expect(server.reached()).toBe(1);
    });
    await watched.manager.close({ connectionId: 'gateway' });

    return { ended, watched };
}

describe('cancelling a connection that is still dialling', () => {
    let silent: Silent | undefined;

    afterEach(async () => {
        vi.useRealTimers();
        await silent?.close();
        silent = undefined;
    });

    /**
     * The handshake clock is twenty seconds: the button that says Cancel must not wait for it, so
     * the server has to see the socket go, and the clock of the attempt has to go with it.
     */
    it.each(Object.entries(DIALS))(
        'lets go of the half-open %s socket at once',
        async (_, dial) => {
            vi.useFakeTimers({
                toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
            });
            silent = await startSilentServer();

            const server = silent;
            const { ended, watched } = await dialAndCancel(server, dial);

            // The open ends first: it is the proof that the cancel reached the client.
            expect(await ended).toBeInstanceOf(SocketOpenCancelledError);
            await vi.waitFor(
                async () => {
                    expect(await server.held()).toBe(0);
                },
                { timeout: 1_000 },
            );

            expect(watched.states.at(-1)?.state).toBe('closed');
            // The person cancelled: nothing failed, so the socket never reads as an error.
            expect(watched.states.map((push) => push.state)).not.toContain('error');
            expect(vi.getTimerCount()).toBe(0);
            watched.manager.disposeAll();
        },
    );

    /** Leaving an origin disposes of everything: whoever waits on an open hears of it too. */
    it.each(Object.entries(DIALS))(
        'ends the open of a half-open %s socket when the manager lets go of all',
        async (_, dial) => {
            vi.useFakeTimers({
                toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
            });
            silent = await startSilentServer();

            const server = silent;
            const watched = watchManager();
            const ended = watched.manager.open(dial(server.port)).then(
                () => undefined,
                (error: unknown) => error,
            );

            await vi.waitFor(() => {
                expect(server.reached()).toBe(1);
            });
            watched.manager.disposeAll();

            expect(await ended).toBeInstanceOf(SocketOpenCancelledError);
            expect(vi.getTimerCount()).toBe(0);
        },
    );
});
