import { afterEach, describe, expect, it } from 'vitest';

import {
    DIALECTS,
    startDialectServer,
    startsOf,
    type Answering,
    type Dialect,
} from '../support/graphql-dialects.js';
import { frameOf } from '../support/graphql-frame.js';
import { FAST_RECONNECT, GRAPHQL, timelineOf } from '../support/graphql-manager.js';
import type { ScriptedServer } from '../support/graphql-scripted-server.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { waitFor } from '../support/wait-for.js';

let server: ScriptedServer | undefined;
let watch: ManagerWatch | undefined;

afterEach(async () => {
    watch?.manager.disposeAll();
    await server?.close();
    server = undefined;
    watch = undefined;
});

async function connect(
    dialect: Dialect,
    answering: Answering,
): Promise<{ server: ScriptedServer; watch: ManagerWatch }> {
    const opened = await startDialectServer(dialect, answering);
    const watched = watchManager({ reconnect: FAST_RECONNECT });

    server = opened;
    watch = watched;
    await watched.manager.open({ ...GRAPHQL, url: opened.url });

    return { server: opened, watch: watched };
}

function stopsOf(served: ScriptedServer, dialect: Dialect, id: string): number {
    return served.received().filter((text) => {
        const frame = frameOf(text);

        return frame.type === dialect.stop && frame.id === id;
    }).length;
}

function opensOf(watched: ManagerWatch): number {
    return watched.states.filter((push) => push.state === 'open').length;
}

function cut(served: ScriptedServer, code: number): void {
    for (const client of served.clients()) {
        client.close(code, 'cut');
    }
}

/** Drops the socket and waits for the next one to be open: what comes after is the reconnection. */
async function dropAndReturn(served: ScriptedServer, watched: ManagerWatch): Promise<void> {
    const opens = opensOf(watched);

    cut(served, 1012);
    await waitFor(() => {
        expect(opensOf(watched)).toBe(opens + 1);
    });
}

/**
 * Waits until everything the manager wrote on the new socket has reached the server: a
 * subscription started behind it arrives after it, on the same socket, so once the marker is
 * there, an operation written again would be too.
 */
async function behindMarker(
    dialect: Dialect,
    served: ScriptedServer,
    watched: ManagerWatch,
    marker: string,
): Promise<void> {
    await watched.manager.startOperation({
        connectionId: 'api',
        operationId: marker,
        payload: { query: 'subscription { marker }' },
        resume: true,
    });
    await waitFor(() => {
        expect(startsOf(served, dialect, marker)).toBe(1);
    });
}

/** How the timeline says each operation ended that the app gave up: the way, and which one. */
function endsOf(watched: ManagerWatch): (string | undefined)[][] {
    return watched.records
        .filter(
            (record) =>
                record.graphql?.message === 'lost' || record.graphql?.message === 'interrupted',
        )
        .map((record) => [record.graphql?.message, record.graphql?.operationId]);
}

function lostOf(watched: ManagerWatch): (string | undefined)[] {
    return watched.records
        .filter((record) => record.graphql?.message === 'lost')
        .map((record) => record.graphql?.operationId);
}

describe.each(DIALECTS)('the operations a socket lost, over $name', (dialect) => {
    it('does not write a mutation again that the server never answered', async () => {
        const { server: served, watch: watched } = await connect(dialect, 'silent');

        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'mut-1',
            payload: { query: 'mutation { save }' },
        });
        await waitFor(() => {
            expect(startsOf(served, dialect, 'mut-1')).toBe(1);
        });
        await dropAndReturn(served, watched);
        await behindMarker(dialect, served, watched, 'marker-1');

        expect(startsOf(served, dialect, 'mut-1')).toBe(1);
    });

    /** The server said something and the `complete` that would have closed the matter never came. */
    it('does not write a mutation again that answered and was never completed', async () => {
        const { server: served, watch: watched } = await connect(dialect, 'next');

        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'mut-2',
            payload: { query: 'mutation { save }' },
        });
        await waitFor(() => {
            expect(timelineOf(watched)).toContain('in next mut-2');
        });
        await dropAndReturn(served, watched);
        await behindMarker(dialect, served, watched, 'marker-1');

        expect(startsOf(served, dialect, 'mut-2')).toBe(1);
    });

    it('does not write a query again that is marked not to resume', async () => {
        const { server: served, watch: watched } = await connect(dialect, 'silent');

        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'qry-1',
            payload: { query: '{ hello }' },
            resume: false,
        });
        await waitFor(() => {
            expect(startsOf(served, dialect, 'qry-1')).toBe(1);
        });
        await dropAndReturn(served, watched);
        await behindMarker(dialect, served, watched, 'marker-1');

        expect(startsOf(served, dialect, 'qry-1')).toBe(1);
    });

    /** What nobody marked is not asked for again, whatever the document says: the transport reads no GraphQL. */
    it('does not resume what nobody marked, even a subscription', async () => {
        const { server: served, watch: watched } = await connect(dialect, 'silent');

        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'sub-1',
            payload: { query: 'subscription { ticks }' },
        });
        await waitFor(() => {
            expect(startsOf(served, dialect, 'sub-1')).toBe(1);
        });
        await dropAndReturn(served, watched);
        await behindMarker(dialect, served, watched, 'marker-1');

        expect(startsOf(served, dialect, 'sub-1')).toBe(1);
    });

    it('asks again, under the same name, for what is marked to resume', async () => {
        const { server: served, watch: watched } = await connect(dialect, 'silent');

        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'sub-2',
            payload: { query: 'subscription { ticks }' },
            resume: true,
        });
        await waitFor(() => {
            expect(startsOf(served, dialect, 'sub-2')).toBe(1);
        });
        await dropAndReturn(served, watched);
        await waitFor(() => {
            expect(startsOf(served, dialect, 'sub-2')).toBe(2);
        });
    });

    it('says once, on the timeline, which operations it gave up, by the name they were sent from', async () => {
        const { server: served, watch: watched } = await connect(dialect, 'silent');

        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'mut-3',
            payload: { query: 'mutation { save }' },
            origin: 'Save order',
        });
        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'qry-2',
            payload: { query: '{ hello }' },
        });
        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'sub-3',
            payload: { query: 'subscription { ticks }' },
            resume: true,
        });
        await waitFor(() => {
            expect(startsOf(served, dialect, 'sub-3')).toBe(1);
        });
        await dropAndReturn(served, watched);
        await behindMarker(dialect, served, watched, 'marker-1');
        await dropAndReturn(served, watched);
        await behindMarker(dialect, served, watched, 'marker-2');

        expect(lostOf(watched)).toEqual(['mut-3', 'qry-2']);
        expect(watched.records.find((record) => record.graphql?.message === 'lost')).toMatchObject({
            origin: 'Save order',
        });
    });

    it('has nothing alive to stop once it gave an operation up', async () => {
        const { server: served, watch: watched } = await connect(dialect, 'silent');

        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'mut-4',
            payload: { query: 'mutation { save }' },
        });
        await waitFor(() => {
            expect(startsOf(served, dialect, 'mut-4')).toBe(1);
        });
        await dropAndReturn(served, watched);
        await watched.manager.stopOperation({ connectionId: 'api', operationId: 'mut-4' });
        await behindMarker(dialect, served, watched, 'marker-1');

        expect(stopsOf(served, dialect, 'mut-4')).toBe(0);
    });

    /** No try is left to ask again with, and the operation was lost all the same. */
    it('says it also when the close ends the tries', async () => {
        const { server: served, watch: watched } = await connect(dialect, 'silent');

        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'mut-5',
            payload: { query: 'mutation { save }' },
        });
        await waitFor(() => {
            expect(startsOf(served, dialect, 'mut-5')).toBe(1);
        });
        cut(served, 4400);
        await waitFor(() => {
            expect(watched.states.some((push) => push.state === 'error')).toBe(true);
        });

        expect(lostOf(watched)).toEqual(['mut-5']);
    });

    /** The server had said nothing: nobody knows if it ran. */
    it('says an operation the server never answered was lost, and does not write it again', async () => {
        const { server: served, watch: watched } = await connect(dialect, 'silent');

        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'mut-6',
            payload: { query: 'mutation { save }' },
        });
        await waitFor(() => {
            expect(startsOf(served, dialect, 'mut-6')).toBe(1);
        });
        await dropAndReturn(served, watched);
        await behindMarker(dialect, served, watched, 'marker-1');

        expect(endsOf(watched)).toEqual([['lost', 'mut-6']]);
        expect(startsOf(served, dialect, 'mut-6')).toBe(1);
    });

    /** The server had answered and the end never came: it ran, and what is unknown is how it ended. */
    it('says an operation the server answered was interrupted, and does not write it again', async () => {
        const { server: served, watch: watched } = await connect(dialect, 'next');

        await watched.manager.startOperation({
            connectionId: 'api',
            operationId: 'mut-7',
            payload: { query: 'mutation { save }' },
        });
        await waitFor(() => {
            expect(timelineOf(watched)).toContain('in next mut-7');
        });
        await dropAndReturn(served, watched);
        await behindMarker(dialect, served, watched, 'marker-1');

        expect(endsOf(watched)).toEqual([['interrupted', 'mut-7']]);
        expect(startsOf(served, dialect, 'mut-7')).toBe(1);
    });
});
