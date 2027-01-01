import { afterEach, describe, expect, it, vi } from 'vitest';

import { startEchoServer, type EchoServer } from '../support/echo-server.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { startStallingRelay, type StallingRelay } from '../support/stalling-relay.js';
import { waitFor } from '../support/wait-for.js';

const ANSWER_MS = 10_000;
const ID = 'gateway';

/** A wait long enough that only the check can be what dials before the test ends. */
const SLOW_RECONNECT = { baseMs: 60_000, ceilingMs: 60_000, maxAttempts: 10, spread: 0 };

describe('checking the lines after a sleep or a change of network', () => {
    let server: EchoServer | undefined;
    let relay: StallingRelay | undefined;
    let watched: ManagerWatch | undefined;

    async function open(url: string): Promise<ManagerWatch> {
        watched = watchManager({ reconnect: SLOW_RECONNECT });
        await watched.manager.open({ transport: 'websocket', connectionId: ID, url });

        return watched;
    }

    /** Sends a marker and waits for its echo: what the server answered before it has arrived. */
    async function roundTrip({ manager, records }: ManagerWatch): Promise<void> {
        await manager.send({ connectionId: ID, data: 'still there' });
        await waitFor(() => {
            expect(records.filter(({ direction }) => direction === 'in')).toHaveLength(1);
        });
    }

    afterEach(async () => {
        vi.useRealTimers();
        watched?.manager.disposeAll();
        await relay?.close();
        await server?.close();
        relay = undefined;
        server = undefined;
        watched = undefined;
    });

    it('drops an open socket whose server stopped answering, with the keepalive off', async () => {
        server = await startEchoServer();
        relay = await startStallingRelay(server.url);
        const { manager, states } = await open(relay.url);

        relay.stall();
        vi.useFakeTimers();
        manager.checkLines();
        await vi.advanceTimersByTimeAsync(ANSWER_MS);

        await waitFor(() => {
            expect(states.at(-1)).toMatchObject({
                state: 'reconnecting',
                reason: 'keepalive',
                attempt: 1,
            });
        });
    });

    it('leaves a healthy socket as it was: no state, no row', async () => {
        server = await startEchoServer();
        const opened = await open(server.url);

        vi.useFakeTimers();
        opened.manager.checkLines();
        await roundTrip(opened);
        await vi.advanceTimersByTimeAsync(60_000);

        expect(opened.states.map(({ state }) => state)).toEqual(['connecting', 'open']);
        expect(opened.records.map(({ direction }) => direction)).toEqual(['out', 'in']);
    });

    it('asks once when two notices arrive in a row', async () => {
        server = await startEchoServer();
        const opened = await open(server.url);

        opened.manager.checkLines();
        opened.manager.checkLines();
        await roundTrip(opened);

        expect(server.pingCount()).toBe(1);
    });

    it('dials at once the one that waits its turn, one socket and no try more', async () => {
        server = await startEchoServer();
        const { manager, states } = await open(server.url);

        server.closeClients(4000);
        await waitFor(() => {
            expect(states.at(-1)?.state).toBe('reconnecting');
        });

        manager.checkLines();
        manager.checkLines();
        await waitFor(() => {
            expect(states.at(-1)?.state).toBe('open');
        });

        expect(server.accepted()).toBe(2);
        server.closeClients(4000);
        await waitFor(() => {
            expect(states.at(-1)).toMatchObject({ state: 'reconnecting', attempt: 2 });
        });
    });
});
