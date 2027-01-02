import { afterEach, describe, expect, it } from 'vitest';

import type { ActivityRecord } from '../../src/index.js';
import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { startEchoServer } from '../support/echo-server.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { startSocketIoServer } from '../support/socketio-server.js';
import { startSocketIoV2Server } from '../support/socketio-v2-server.js';
import { startStallingRelay, type StallingRelay } from '../support/stalling-relay.js';
import { waitFor } from '../support/wait-for.js';

const ID = 'gateway';
const NO_RECONNECT = { baseMs: 5, ceilingMs: 10, maxAttempts: 0, spread: 0 };

/** More than the two systems between the ends keep for a line nobody reads. */
const HEAVY = 'x'.repeat(16 * 1024 * 1024);

/** One system takes the heavy frame whole and a few behind it; the last of these has to wait. */
const BEHIND = 12;

/** Lets what was written reach the system before the next frame, as the sends of a person do. */
function written(): Promise<void> {
    return new Promise((resolve) => {
        setImmediate(resolve);
    });
}

const closers: (() => unknown)[] = [];

afterEach(async () => {
    for (const close of closers.splice(0).reverse()) {
        await close();
    }
});

/** A connection opened through a line the test can hold still and break. */
async function through(
    server: { url: string; close: () => unknown },
    how: Partial<OpenConnectionRequest>,
): Promise<{ relay: StallingRelay; watched: ManagerWatch }> {
    const relay = await startStallingRelay(server.url);
    const watched = watchManager({ reconnect: NO_RECONNECT });

    closers.push(
        () => server.close(),
        () => relay.close(),
        () => {
            watched.manager.disposeAll();
        },
    );
    await watched.manager.open({
        connectionId: ID,
        transport: 'websocket',
        url: relay.url,
        ...how,
    });

    return { relay, watched };
}

/** The sends of the timeline that are said never to have left. */
function unsentOf(records: readonly ActivityRecord[]): ActivityRecord[] {
    const numbers = new Set(
        records.filter((record) => record.unsent === true).map((record) => record.sendId),
    );

    return records.filter((record) => record.unsent !== true && numbers.has(record.sendId));
}

/** No reconnect is left to try, so a dropped line ends in its failure. */
async function dropped(watched: ManagerWatch): Promise<void> {
    await waitFor(() => {
        expect(watched.states.at(-1)?.state).toBe('error');
    });
}

const SERVERS = {
    websocket: { how: { transport: 'websocket' }, start: startEchoServer },
    'socketio v4': {
        how: { transport: 'socketio', engineTransport: 'websocket-only' },
        start: startSocketIoServer,
    },
    'socketio v2': {
        how: { transport: 'socketio', socketioVersion: 'v2', engineTransport: 'websocket-only' },
        start: startSocketIoV2Server,
    },
} as const;

describe.each(Object.entries(SERVERS))('a %s line that drops', (_name, { how, start }) => {
    it('says which sends never left', async () => {
        const { relay, watched } = await through(await start(), how);

        relay.stall();
        await watched.manager.send({ connectionId: ID, data: HEAVY, event: 'heavy' });
        await written();

        for (let sent = 0; sent < BEHIND; sent += 1) {
            await watched.manager.send({
                connectionId: ID,
                data: `n${String(sent)}`,
                event: 'light',
            });
            await written();
        }

        relay.cut();
        await dropped(watched);

        const out = watched.records.filter((record) => record.data !== '');
        const unsent = unsentOf(watched.records);

        expect(out).toHaveLength(1 + BEHIND);
        expect(unsent.at(-1)?.data).toBe(`n${String(BEHIND - 1)}`);
        // What was written in order is lost in order: everything after the first that stayed.
        expect(unsent).toEqual(out.slice(out.length - unsent.length));
    });

    it('says which sends never left when the person closes it', async () => {
        const { relay, watched } = await through(await start(), how);

        relay.stall();
        await watched.manager.send({ connectionId: ID, data: HEAVY, event: 'heavy' });
        await written();

        for (let sent = 0; sent < BEHIND; sent += 1) {
            await watched.manager.send({
                connectionId: ID,
                data: `n${String(sent)}`,
                event: 'light',
            });
            await written();
        }

        await watched.manager.close({ connectionId: ID });
        await waitFor(() => {
            expect(watched.states.at(-1)?.state).toBe('closed');
        });

        const unsent = unsentOf(watched.records);

        expect(unsent.at(-1)?.data).toBe(`n${String(BEHIND - 1)}`);
        expect(unsent).toEqual(
            watched.records.filter((record) => record.data !== '').slice(-unsent.length),
        );
    });

    it('says nothing of the sends that left', async () => {
        const { relay, watched } = await through(await start(), how);

        await watched.manager.send({ connectionId: ID, data: 'hola', event: 'light' });
        await waitFor(() => {
            expect(watched.records.some((record) => record.data === 'hola')).toBe(true);
        });
        relay.cut();
        await dropped(watched);

        expect(watched.records.filter((record) => record.unsent === true)).toEqual([]);
    });
});

describe('a Socket.IO line that drops', () => {
    it('by polling, loses what waited behind the request in flight and not what it carries', async () => {
        const { relay, watched } = await through(await startSocketIoServer(), {
            transport: 'socketio',
            engineTransport: 'polling-only',
        });

        relay.stall();
        await watched.manager.send({ connectionId: ID, data: 'carried', event: 'light' });
        await watched.manager.send({ connectionId: ID, data: 'behind', event: 'light' });
        relay.cut();
        await dropped(watched);

        expect(unsentOf(watched.records).map((record) => record.data)).toEqual(['behind']);
    });

    it('closes the wait of an emission that left as lost, and never as out of time', async () => {
        const server = await startSocketIoServer();

        server.ignore('silent');

        const { relay, watched } = await through(server, { transport: 'socketio' });

        await watched.manager.send({
            connectionId: ID,
            data: 'hola',
            event: 'silent',
            expectAck: { timeoutMs: 60_000 },
        });
        await waitFor(() => {
            expect(server.received()).toContain('hola');
        });
        relay.cut();
        await dropped(watched);

        const asked = watched.records.find((record) => record.data === 'hola');
        const waits = watched.records.filter((record) => record.replyTo !== undefined);

        expect(waits).toHaveLength(1);
        expect(waits[0]).toMatchObject({ event: 'silent', lost: true, replyTo: asked?.id });
        expect(waits[0]?.timedOut).toBeUndefined();
    });

    it('opens no wait for the answer to an emission that never left', async () => {
        const { relay, watched } = await through(await startSocketIoServer(), {
            transport: 'socketio',
            engineTransport: 'polling-only',
        });

        relay.stall();
        await watched.manager.send({ connectionId: ID, data: 'carried', event: 'light' });
        await watched.manager.send({
            connectionId: ID,
            data: 'behind',
            event: 'light',
            expectAck: { timeoutMs: 60_000 },
        });
        relay.cut();
        await dropped(watched);

        expect(unsentOf(watched.records).map((record) => record.data)).toEqual(['behind']);
        expect(watched.records.filter((record) => record.lost === true)).toEqual([]);
    });
});
