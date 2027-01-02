import { GrpcUrlError, MetadataError } from '@mandor/grpc';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { openClosureOf, settlePendingOpen } from '../../src/manager/open-closure.js';
import { SocketOpenError } from '../../src/manager/socket-open-error.js';
import { endGraphqlSessions, GRAPHQL } from '../support/graphql-manager.js';
import { startGraphqlServer } from '../support/graphql-server.js';
import { managed } from '../support/managed-grpc.js';
import { watchManager } from '../support/manager-watch.js';

const CLOSURE = { code: 4403, reason: 'Forbidden' };

afterEach(endGraphqlSessions);

describe('the close that ended a socket before it opened', () => {
    it('is kept by the transports whose close codes say why', () => {
        expect(openClosureOf('graphql', CLOSURE)).toEqual(CLOSURE);
    });

    it('is dropped by the transports whose close codes mean nothing in particular', () => {
        expect(openClosureOf('websocket', CLOSURE)).toBeUndefined();
        expect(openClosureOf('socketio', CLOSURE)).toBeUndefined();
        expect(openClosureOf('stomp', CLOSURE)).toBeUndefined();
    });

    /** A server that refuses the `connection_init` closes the socket before the ack: the open fails with that code. */
    it('rides on the refusal of a GraphQL open, so the window can say why', async () => {
        const server = await startGraphqlServer({ accepts: () => false });
        const watch = watchManager();

        try {
            const opened = watch.manager.open({ ...GRAPHQL, url: server.url });

            await expect(opened).rejects.toBeInstanceOf(SocketOpenError);
            await expect(opened).rejects.toMatchObject({
                reason: 'rejected',
                closure: { code: 4403, reason: expect.any(String) as string },
            });
        } finally {
            watch.manager.disposeAll();
            await server.close();
        }
    });
});

describe('a header gRPC cannot carry', () => {
    it.each([
        { headers: { 'x-name': 'Ñandú' }, key: 'x-name' },
        { headers: { 'x name': 'a' }, key: 'x name' },
        { headers: { 'x-bytes-bin': '***' }, key: 'x-bytes-bin' },
        { headers: { te: 'trailers' }, key: 'te' },
    ])('turns the open down naming $key, not as a socket that closed', async ({ headers, key }) => {
        const opened = managed('grpc://127.0.0.1:9', { headers });

        await expect(opened).rejects.toBeInstanceOf(MetadataError);
        await expect(opened).rejects.toMatchObject({ key });
    });

    it('names an authority gRPC cannot carry the same way', async () => {
        const opened = managed('grpc://127.0.0.1:9', { grpc: { authority: 'a b' } });

        await expect(opened).rejects.toBeInstanceOf(GrpcUrlError);
    });
});

describe('the open that waits for its socket', () => {
    it('is answered once when the socket opens, and forgotten', () => {
        const resolve = vi.fn();
        const connection = { pendingOpen: { resolve, reject: vi.fn() } };

        settlePendingOpen(connection);
        settlePendingOpen(connection);

        expect(resolve).toHaveBeenCalledTimes(1);
        expect(connection.pendingOpen).toBeUndefined();
    });
});
