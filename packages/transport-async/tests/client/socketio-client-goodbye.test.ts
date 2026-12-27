import { afterEach, describe, expect, it } from 'vitest';

import type { SocketIoClient } from '../../src/client/socketio-client.js';
import { startSessionServer, type SessionServer } from '../support/session-server.js';
import { watchSocketIoClient } from '../support/socketio-client-watch.js';
import { waitFor } from '../support/wait-for.js';

let server: SessionServer | undefined;

afterEach(async () => {
    await server?.close();
});

const LEAVES: Record<'close' | 'dispose', (client: SocketIoClient) => void> = {
    close: (client) => {
        client.close();
    },
    dispose: (client) => {
        client.dispose();
    },
};

describe('a Socket.IO client that leaves while it joins', () => {
    it.each([
        ['close', 'polling-only'],
        ['close', 'polling-then-upgrade'],
        ['close', 'websocket-only'],
        ['dispose', 'polling-only'],
        ['dispose', 'polling-then-upgrade'],
        ['dispose', 'websocket-only'],
    ] as const)('tells the server it left, on %s over %s', async (leave, engineTransport) => {
        server = await startSessionServer();
        const { client } = watchSocketIoClient(server.url, { engineTransport });

        server.onJoin(() => {
            LEAVES[leave](client);
        });
        client.open();

        await waitFor(() => {
            expect(server?.ends()).toEqual(['transport close']);
        });
        expect(server.sessions()).toBe(0);
    });

    /** The join clock runs out on an engine that sits idle, its goodbye the last thing to go. */
    it('tells the server it left when it gives the join up', async () => {
        server = await startSessionServer();
        const { client, seen } = watchSocketIoClient(server.url, {
            engineTransport: 'polling-only',
            handshakeTimeoutMs: 200, // timing-policy: the handshake deadline is what leaves here
        });

        client.open();

        await waitFor(() => {
            expect(server?.ends()).toEqual(['transport close']);
        });
        expect(seen.states).toEqual(['connecting', 'error', 'closed']);
        expect(server.sessions()).toBe(0);
    });

    /**
     * The server let it in and the client may not have read so yet: how far the answer got
     * decides what is in flight, and no poll may be left to break. Every moment is tried.
     */
    it('leaves no session behind, at whatever moment of its join it closes', async () => {
        server = await startSessionServer();

        for (let moment = 0; moment < MOMENTS; moment += 1) {
            const { client } = watchSocketIoClient(server.openUrl);
            const asked = new Promise<void>((resolve) => {
                server?.onJoin(resolve);
            });

            client.open();
            await asked;
            await turns(moment % TURNS);
            client.close();

            await waitFor(() => {
                expect(server?.sessions()).toBe(0);
            });
            client.dispose();
        }
    });
});

/** How many turns of the event loop a moment may wait, and how many moments are tried. */
const TURNS = 8;
const MOMENTS = TURNS * 5;

function turns(count: number): Promise<void> {
    if (count === 0) {
        return Promise.resolve();
    }

    return new Promise((resolve) => {
        setImmediate(() => {
            resolve(turns(count - 1));
        });
    });
}
