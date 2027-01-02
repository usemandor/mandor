import { afterEach, describe, expect, it } from 'vitest';

import { ConnectionManagerError } from '../../src/manager/connection-manager-error.js';
import { OperationError } from '../../src/manager/operation-error.js';
import { startEchoServer, type EchoServer } from '../support/echo-server.js';
import { startAckOnlyServer, type ScriptedServer } from '../support/graphql-scripted-server.js';
import {
    endGraphqlSessions,
    GRAPHQL,
    openGraphqlManager,
    timelineOf,
} from '../support/graphql-manager.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { waitFor } from '../support/wait-for.js';

let scripted: ScriptedServer | undefined;
let echo: EchoServer | undefined;
let watched: ManagerWatch | undefined;

afterEach(async () => {
    watched?.manager.disposeAll();
    await endGraphqlSessions();
    await scripted?.close();
    await echo?.close();
    scripted = undefined;
    echo = undefined;
    watched = undefined;
});

/** What the server said was wrong, as the rejection carries it. */
function payloadOf(failure: unknown): unknown {
    return failure instanceof OperationError ? failure.payload : undefined;
}

describe('operations on a connection that is not GraphQL', () => {
    it('refuses an operation the connection cannot carry', async () => {
        echo = await startEchoServer();
        watched = watchManager();
        await watched.manager.open({
            transport: 'websocket',
            connectionId: 'plain',
            url: echo.url,
        });

        await expect(
            watched.manager.startOperation({
                connectionId: 'plain',
                operationId: 'op-1',
                payload: { query: '{ hello }' },
            }),
        ).rejects.toMatchObject({ name: 'OperationError', reason: 'connection-not-graphql' });
    });

    it('refuses an operation, and the stop of one, for a connection it does not hold', async () => {
        watched = watchManager();

        await expect(
            watched.manager.startOperation({
                connectionId: 'ghost',
                operationId: 'op-1',
                payload: { query: '{ hello }' },
            }),
        ).rejects.toBeInstanceOf(ConnectionManagerError);
        await expect(
            watched.manager.stopOperation({ connectionId: 'ghost', operationId: 'op-1' }),
        ).rejects.toBeInstanceOf(ConnectionManagerError);
    });
});

describe('an operation the person sends', () => {
    /** The timeline reads as the conversation: greeting, acknowledgement, the operation and its answers. */
    it('shows the greeting, the operation with where it came from, and what comes back', async () => {
        const { watch } = await openGraphqlManager();

        await watch.manager.startOperation({
            connectionId: 'api',
            operationId: 'op-1',
            payload: { query: '{ hello }' },
            origin: 'Saludo',
        });
        await waitFor(() => {
            expect(timelineOf(watch)).toContain('in complete op-1');
        });

        expect(timelineOf(watch)).toEqual([
            'out init',
            'in ack',
            'out start op-1',
            'in next op-1',
            'in complete op-1',
        ]);
        expect(watch.records[2]).toMatchObject({ origin: 'Saludo' });
    });

    it('stops a live subscription, once, and the server hears it', async () => {
        const { server, watch } = await openGraphqlManager();

        await watch.manager.startOperation({
            connectionId: 'api',
            operationId: 'sub-1',
            payload: { query: 'subscription { ticks }' },
        });
        await waitFor(() => {
            expect(timelineOf(watch)).toContain('in next sub-1');
        });
        await watch.manager.stopOperation({ connectionId: 'api', operationId: 'sub-1' });
        await watch.manager.stopOperation({ connectionId: 'api', operationId: 'sub-1' });
        await waitFor(() => {
            expect(server.stopped()).toBe(1);
            expect(timelineOf(watch)).toContain('out stop sub-1');
        });

        expect(timelineOf(watch).filter((line) => line === 'out stop sub-1')).toHaveLength(1);
    });
});

describe('an operation that asks for its answer', () => {
    /** Introspection is the app asking, not the person: its traffic stays out of the timeline. */
    it('resolves with what the server answered and leaves the timeline alone', async () => {
        const { watch } = await openGraphqlManager();

        const answer = await watch.manager.startOperation({
            connectionId: 'api',
            operationId: 'silent-1',
            payload: { query: '{ hello }' },
            silent: true,
        });

        // A marker sent behind it: once it is on the timeline, whatever the silent one left is there.
        await watch.manager.startOperation({
            connectionId: 'api',
            operationId: 'marker',
            payload: { query: '{ hello }' },
        });
        await waitFor(() => {
            expect(timelineOf(watch)).toContain('in complete marker');
        });

        expect(answer).toEqual({ data: { hello: 'world' } });
        expect(timelineOf(watch).filter((line) => line.includes('silent-1'))).toEqual([]);
    });

    it('rejects with what the server found wrong with the operation', async () => {
        const { watch } = await openGraphqlManager();

        const failure = await watch.manager
            .startOperation({
                connectionId: 'api',
                operationId: 'silent-2',
                payload: { query: '{ nope }' },
                silent: true,
            })
            .catch((error: unknown) => error);

        expect(failure).toBeInstanceOf(OperationError);
        expect(failure).toMatchObject({ reason: 'rejected' });
        expect(JSON.stringify(payloadOf(failure))).toContain('nope');
    });

    it('rejects when the connection is lost before the server answered', async () => {
        scripted = await startAckOnlyServer();
        watched = watchManager();
        await watched.manager.open({ ...GRAPHQL, url: scripted.url });

        const waiting = watched.manager
            .startOperation({
                connectionId: 'api',
                operationId: 'silent-3',
                payload: { query: '{ hello }' },
                silent: true,
            })
            .catch((error: unknown) => error);

        await waitFor(() => {
            expect(scripted?.received()).toHaveLength(2);
        });
        await watched.manager.close({ connectionId: 'api' });

        expect(await waiting).toMatchObject({ name: 'OperationError', reason: 'connection-lost' });
    });

    it('rejects when the person stops it before the server answered', async () => {
        scripted = await startAckOnlyServer();
        watched = watchManager();
        await watched.manager.open({ ...GRAPHQL, url: scripted.url });

        const waiting = watched.manager
            .startOperation({
                connectionId: 'api',
                operationId: 'silent-4',
                payload: { query: '{ hello }' },
                silent: true,
            })
            .catch((error: unknown) => error);

        await waitFor(() => {
            expect(scripted?.received()).toHaveLength(2);
        });
        await watched.manager.stopOperation({ connectionId: 'api', operationId: 'silent-4' });

        expect(await waiting).toMatchObject({ name: 'OperationError', reason: 'stopped' });
    });

    /** Its caller waits on it: it is told as a rejection, never as a frame on the timeline. */
    it('rejects when another open takes the name before the server answered', async () => {
        scripted = await startAckOnlyServer();
        watched = watchManager();
        await watched.manager.open({ ...GRAPHQL, url: scripted.url });

        const waiting = watched.manager
            .startOperation({
                connectionId: 'api',
                operationId: 'silent-5',
                payload: { query: '{ hello }' },
                silent: true,
            })
            .catch((error: unknown) => error);

        await waitFor(() => {
            expect(scripted?.received()).toHaveLength(2);
        });
        await watched.manager.open({ ...GRAPHQL, url: scripted.url });

        expect(await waiting).toMatchObject({ name: 'OperationError', reason: 'connection-lost' });
        expect(timelineOf(watched).filter((line) => line.includes('silent-5'))).toEqual([]);
    });
});
