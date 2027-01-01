import { afterEach, describe, expect, it, vi } from 'vitest';

import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { GRAPHQL } from '../support/graphql-manager.js';
import { startGraphqlServer } from '../support/graphql-server.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { startBroker, type Behaviour } from '../support/mqtt-broker.js';
import { startSocketIoServer } from '../support/socketio-server.js';
import { startSocketIoV2Server } from '../support/socketio-v2-server.js';
import { startStallingRelay } from '../support/stalling-relay.js';
import { connectedFrame, startStompServer, type StompCarrier } from '../support/stomp-server.js';
import { waitFor } from '../support/wait-for.js';

const ANSWER_MS = 10_000;
const SLOW_RECONNECT = { baseMs: 60_000, ceilingMs: 60_000, maxAttempts: 10, spread: 0 };

type Dial = Omit<OpenConnectionRequest, 'connectionId'>;

const closers: (() => unknown)[] = [];

afterEach(async () => {
    vi.useRealTimers();

    for (const close of closers.splice(0).reverse()) {
        await close();
    }
});

/** A manager holding one open connection, both gone when the test ends. */
async function open(request: Dial): Promise<ManagerWatch> {
    const watched = watchManager({ reconnect: SLOW_RECONNECT });

    closers.push(() => {
        watched.manager.disposeAll();
    });
    await watched.manager.open({ connectionId: 'api', ...request });

    return watched;
}

function held<Server extends { close: () => unknown }>(server: Server): Server {
    closers.push(() => server.close());

    return server;
}

/** Asks the lines and lets the time of an answer pass; the clock is the test's from here on. */
async function checkAndWait({ manager }: ManagerWatch, waitMs = ANSWER_MS): Promise<void> {
    vi.useFakeTimers();
    manager.checkLines();
    await vi.advanceTimersByTimeAsync(waitMs);
}

async function droppedForSilence({ states }: ManagerWatch): Promise<void> {
    await waitFor(() => {
        expect(states.at(-1)).toMatchObject({ state: 'reconnecting', reason: 'keepalive' });
    });
}

function statesOf({ states }: ManagerWatch): string[] {
    return states.map(({ state }) => state);
}

describe('a GraphQL socket', () => {
    async function graphql(): Promise<{ watched: ManagerWatch; stall: () => void }> {
        const server = held(await startGraphqlServer());
        const relay = held(await startStallingRelay(server.url));
        const watched = await open({ ...GRAPHQL, url: relay.url });

        return { watched, stall: relay.stall };
    }

    it('falls when its server answers the ping of the protocol no more', async () => {
        const { watched, stall } = await graphql();

        stall();
        await checkAndWait(watched);

        await droppedForSilence(watched);
    });

    it('shows neither the ping nor the pong of a check that was answered', async () => {
        const { watched } = await graphql();

        watched.manager.checkLines();
        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'one',
            payload: { query: '{ hello }' },
        });
        await waitFor(() => {
            expect(watched.records.at(-1)?.graphql?.message).toBe('complete');
        });

        const kinds = watched.records.map(({ graphql }) => graphql?.message);

        expect(kinds).toEqual(['init', 'ack', 'start', 'next', 'complete']);
        expect(statesOf(watched)).toEqual(['connecting', 'open']);
    });
});

describe('an MQTT connection', () => {
    async function mqtt(behaviour: Behaviour = () => undefined) {
        const server = held(await startBroker({ behaviour }));
        const watched = await open({ transport: 'mqtt', url: server.url });

        return { watched, server };
    }

    it('falls when its broker answers no PINGREQ', async () => {
        const { watched } = await mqtt((packet) => packet.cmd === 'pingreq' || undefined);

        await checkAndWait(watched);

        await droppedForSilence(watched);
    });

    it('stays as it was when the broker answers', async () => {
        const { watched, server } = await mqtt();

        watched.manager.checkLines();
        await waitFor(() => {
            expect(server.peers[0]?.received.map(({ cmd }) => cmd)).toContain('pingreq');
        });
        vi.useFakeTimers();
        await vi.advanceTimersByTimeAsync(30_000);

        expect(statesOf(watched)).toEqual(['connecting', 'open']);
    });
});

describe('a STOMP connection', () => {
    async function stomp(carrier: StompCarrier, beats: string) {
        const server = held(
            await startStompServer(carrier, (frame, peer) => {
                if (frame.startsWith('CONNECT')) {
                    peer.write(connectedFrame('1.2', `heart-beat:${beats}\n`));
                }
            }),
        );
        const watched = await open({
            transport: 'stomp',
            url: server.url,
            stomp: { heartbeat: { sendMs: 0, receiveMs: 60_000 } },
        });

        return { watched, server };
    }

    it('falls over a websocket whose ping is answered no more', async () => {
        const { watched, server } = await stomp('ws', '0,0');

        server.peers[0]?.stall();
        await checkAndWait(watched);

        await droppedForSilence(watched);
    });

    it('falls over a bare socket when the beat the server promised does not come', async () => {
        const { watched } = await stomp('tcp', '1000,0');

        // The wait of one of the server beats, and the time of an answer past it.
        await checkAndWait(watched, 60_000 + ANSWER_MS);

        await droppedForSilence(watched);
    });

    it('only writes a beat over a bare socket whose server promised none', async () => {
        const { watched, server } = await stomp('tcp', '0,0');
        const heard = server.heard();

        watched.manager.checkLines();
        await waitFor(() => {
            expect(server.heard()).toBe(`${heard}\n`);
        });
        vi.useFakeTimers();
        await vi.advanceTimersByTimeAsync(600_000);

        expect(statesOf(watched)).toEqual(['connecting', 'open']);
    });
});

describe('a Socket.IO connection', () => {
    const SERVERS = { v4: startSocketIoServer, v2: () => startSocketIoV2Server() };

    async function socketIo(
        version: 'v4' | 'v2',
        engineTransport: 'websocket-only' | 'polling-only',
    ) {
        const server = held(await SERVERS[version]());
        const relay = held(await startStallingRelay(server.url));
        const watched = await open({
            transport: 'socketio',
            url: relay.url,
            socketioVersion: version,
            engineTransport,
        });

        return { watched, stall: relay.stall };
    }

    it.each([
        ['v4', 'websocket-only'],
        ['v2', 'websocket-only'],
        ['v2', 'polling-only'],
    ] as const)('of %s over %s falls when the server answers no more', async (version, how) => {
        const { watched, stall } = await socketIo(version, how);

        stall();
        await checkAndWait(watched);

        await droppedForSilence(watched);
    });

    it.each(['v4', 'v2'] as const)('of %s stays as it was when it is healthy', async (version) => {
        const { watched } = await socketIo(version, 'websocket-only');

        watched.manager.checkLines();
        await watched.manager.send({ connectionId: 'api', event: 'echo', data: 'still there' });
        await waitFor(() => {
            expect(watched.records.filter(({ direction }) => direction === 'in')).toHaveLength(1);
        });
        vi.useFakeTimers();
        await vi.advanceTimersByTimeAsync(ANSWER_MS);

        expect(statesOf(watched)).toEqual(['connecting', 'open']);
    });

    it('of v4 by polling is left alone: the protocol gives a client no ping there', async () => {
        const { watched, stall } = await socketIo('v4', 'polling-only');

        stall();
        await checkAndWait(watched);

        expect(statesOf(watched)).toEqual(['connecting', 'open']);
    });
});
