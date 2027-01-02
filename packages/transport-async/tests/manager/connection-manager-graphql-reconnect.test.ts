import { afterEach, describe, expect, it } from 'vitest';

import { WsClientError } from '../../src/client/ws-client-error.js';
import {
    endGraphqlSessions,
    FAST_RECONNECT,
    GRAPHQL,
    openGraphqlManager,
    timelineOf,
} from '../support/graphql-manager.js';
import { startGraphqlServer } from '../support/graphql-server.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { waitFor } from '../support/wait-for.js';

afterEach(endGraphqlSessions);

describe('an operation sent while the socket is down', () => {
    it('is refused while the socket is down, and the person is told so', async () => {
        const { server, watch } = await openGraphqlManager({
            reconnect: {
                baseMs: 500,
                ceilingMs: 500,
                maxAttempts: Number.POSITIVE_INFINITY,
                spread: 0,
            },
        });

        server.closeClients(1012, 'restart');
        await waitFor(() => {
            expect(watch.states.at(-1)?.state).toBe('reconnecting');
        });

        await expect(
            watch.manager.startOperation({
                connectionId: 'api',
                operationId: 'op-1',
                payload: { query: '{ hello }' },
            }),
        ).rejects.toBeInstanceOf(WsClientError);
    });
});

describe('how a GraphQL socket ended', () => {
    /** The window explains a close by its code: the push carries what the server said, word for word. */
    it('says the code and the reason of a socket the server closed on an open connection', async () => {
        const { server, watch } = await openGraphqlManager({ reconnect: FAST_RECONNECT });

        server.closeClients(4403, 'Forbidden');
        await waitFor(() => {
            expect(watch.states.some((push) => push.state === 'reconnecting')).toBe(true);
        });

        expect(watch.states.find((push) => push.state === 'reconnecting')).toEqual({
            attempt: 1,
            closure: { code: 4403, reason: 'Forbidden' },
            connectionId: 'api',
            state: 'reconnecting',
        });
    });
});

/** What the window was told of the states, in order. */
function statesOf(watch: ManagerWatch): string[] {
    return watch.states.map((push) => push.state);
}

describe('a close the protocol calls fatal', () => {
    /**
     * A server that answers the same way would only be asked the same five more times, and it is
     * not a connection the window may open on its own when the network comes back.
     */
    it('ends the tries at once, with the code of the close on the error', async () => {
        const { server, watch } = await openGraphqlManager({ reconnect: FAST_RECONNECT });

        server.closeClients(4400, 'Bad request');
        await waitFor(() => {
            expect(watch.states.some((push) => push.state === 'error')).toBe(true);
        });

        const error = watch.states.find((push) => push.state === 'error');

        expect(error).toEqual({
            attempt: 0,
            closure: { code: 4400, reason: 'Bad request' },
            connectionId: 'api',
            state: 'error',
        });
        expect(error).not.toHaveProperty('exhausted');
        expect(statesOf(watch)).not.toContain('reconnecting');
        expect(statesOf(watch).filter((state) => state === 'open')).toHaveLength(1);
    });
});

describe('credentials a server stops taking on an open socket', () => {
    /** The token ran out: the return greets with a new one. Turned down again, it is no token. */
    it('comes back once, and ends when it is turned down before the socket settled', async () => {
        const { server, watch } = await openGraphqlManager({ reconnect: FAST_RECONNECT });

        server.closeClients(4401, 'Unauthorized');
        await waitFor(() => {
            expect(statesOf(watch).filter((state) => state === 'open')).toHaveLength(2);
        });

        server.closeClients(4401, 'Unauthorized');
        await waitFor(() => {
            expect(statesOf(watch).at(-1)).toBe('error');
        });

        expect(statesOf(watch).filter((state) => state === 'reconnecting')).toHaveLength(1);
        expect(server.params()).toHaveLength(2);
    });
});
describe('the operations a socket lost', () => {
    /** A subscription is the person's wish to keep listening: the new socket asks again, under the same name. */
    it('asks again for a live subscription, under the same name, once the socket is back', async () => {
        const { server, watch } = await openGraphqlManager({ reconnect: FAST_RECONNECT });

        await watch.manager.startOperation({
            connectionId: 'api',
            operationId: 'sub-2',
            payload: { query: 'subscription { ticks }' },
            origin: 'Pulso',
            resume: true,
        });
        await waitFor(() => {
            expect(server.started()).toBe(1);
        });
        server.closeClients(1012, 'restart');
        await waitFor(() => {
            expect(server.started()).toBe(2);
            expect(
                watch.records.filter((record) => record.graphql?.message === 'start'),
            ).toHaveLength(2);
        });

        const starts = watch.records.filter((record) => record.graphql?.message === 'start');

        expect(starts.map((record) => record.graphql?.operationId)).toEqual(['sub-2', 'sub-2']);
        expect(starts.map((record) => record.origin)).toEqual(['Pulso', 'Pulso']);
    });

    it('gives what it was to ask again a frame of its own when the tries run out', async () => {
        const server = await startGraphqlServer();
        const watch = watchManager({
            reconnect: { baseMs: 5, ceilingMs: 10, maxAttempts: 2, spread: 0 },
        });

        await watch.manager.open({ ...GRAPHQL, url: server.url });
        await watch.manager.startOperation({
            connectionId: 'api',
            operationId: 'sub-4',
            payload: { query: 'subscription { ticks }' },
            resume: true,
        });
        await waitFor(() => {
            expect(timelineOf(watch)).toContain('in next sub-4');
        });
        await server.close();

        await waitFor(() => {
            expect(statesOf(watch).at(-1)).toBe('error');
        });
        expect(timelineOf(watch).at(-1)).toBe('out interrupted sub-4');
        expect(statesOf(watch).filter((state) => state === 'error')).toHaveLength(1);
        watch.manager.disposeAll();
    });

    it('gives up what the old socket was to ask again when its id is opened anew', async () => {
        const { server, watch } = await openGraphqlManager({ reconnect: FAST_RECONNECT });

        await watch.manager.startOperation({
            connectionId: 'api',
            operationId: 'sub-5',
            payload: { query: 'subscription { ticks }' },
            resume: true,
        });
        await waitFor(() => {
            expect(timelineOf(watch)).toContain('in next sub-5');
        });
        await watch.manager.open({ ...GRAPHQL, url: server.url });

        expect(timelineOf(watch)).toContain('out interrupted sub-5');
        expect(server.started()).toBe(1);
    });

    it('does not ask again for an operation that already finished', async () => {
        const { server, watch } = await openGraphqlManager({ reconnect: FAST_RECONNECT });

        await watch.manager.startOperation({
            connectionId: 'api',
            operationId: 'done-1',
            payload: { query: '{ hello }' },
        });
        await waitFor(() => {
            expect(timelineOf(watch)).toContain('in complete done-1');
        });
        server.closeClients(1012, 'restart');
        await waitFor(() => {
            expect(watch.states.filter((push) => push.state === 'open')).toHaveLength(2);
        });

        expect(timelineOf(watch).filter((line) => line === 'out start done-1')).toHaveLength(1);
    });

    /** The person stopped it while the socket was down: there is no one to tell, and nothing to ask again. */
    it('forgets an operation stopped while the socket is down, and does not ask for it again', async () => {
        const { server, watch } = await openGraphqlManager({
            reconnect: {
                baseMs: 150,
                ceilingMs: 150,
                maxAttempts: Number.POSITIVE_INFINITY,
                spread: 0,
            },
        });

        await watch.manager.startOperation({
            connectionId: 'api',
            operationId: 'sub-3',
            payload: { query: 'subscription { ticks }' },
            resume: true,
        });
        await waitFor(() => {
            expect(server.started()).toBe(1);
        });
        server.closeClients(1012, 'restart');
        await waitFor(() => {
            expect(watch.states.at(-1)?.state).toBe('reconnecting');
        });
        await watch.manager.stopOperation({ connectionId: 'api', operationId: 'sub-3' });
        await waitFor(() => {
            expect(watch.states.filter((push) => push.state === 'open')).toHaveLength(2);
        });

        expect(server.started()).toBe(1);
        expect(timelineOf(watch).filter((line) => line.includes('stop'))).toEqual([]);
    });
});
