import { randomUUID } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startGraphqlSockets, type GraphqlSockets } from './support/graphql-sockets.js';

let sockets: GraphqlSockets;

beforeEach(async () => {
    sockets = await startGraphqlSockets();
});

afterEach(async () => {
    await sockets.close();
    await sockets.stop();
});

function answered(text: string): void {
    expect(
        sockets.frames().some((frame) => frame.direction === 'in' && frame.data.includes(text)),
    ).toBe(true);
}

describe('the operations of an open GraphQL connection', () => {
    it('runs an operation and puts what the server answered on the timeline', async () => {
        await sockets.openAndWait();

        await expect(sockets.start('{ hello }')).resolves.toEqual({ ok: true, value: {} });
        await vi.waitFor(() => {
            answered('world');
        });
    });

    it('marks what it sends with the item it came from', async () => {
        await sockets.openAndWait();
        await sockets.start('{ hello }');
        await vi.waitFor(() => {
            expect(sockets.frames().some((frame) => frame.origin === 'Watch orders')).toBe(true);
        });
    });

    it('ends a subscription the server was still running', async () => {
        const id = randomUUID();

        await sockets.openAndWait();
        await sockets.start('subscription { ticks }', id);
        await vi.waitFor(() => {
            expect(sockets.server.started()).toBe(1);
        });
        await expect(sockets.stopOperation(id)).resolves.toEqual({ ok: true, value: {} });
        await vi.waitFor(() => {
            expect(sockets.server.stopped()).toBe(1);
        });
    });

    it('never starts an operation stopped while it was still being prepared', async () => {
        const stopped = randomUUID();
        const next = randomUUID();

        await sockets.openAndWait();

        const starting = sockets.start('subscription { ticks }', stopped);

        await sockets.stopOperation(stopped);
        await expect(starting).resolves.toEqual({ ok: true, value: {} });
        await sockets.start('{ hello }', next);
        await vi.waitFor(() => {
            answered('world');
        });
        expect(sockets.server.operations()).toEqual([next]);
    });

    it('refuses an operation when the connection has no open socket', async () => {
        await expect(sockets.start('{ hello }')).resolves.toMatchObject({
            ok: false,
            error: { code: 'ws-send-failed' },
        });
    });

    it('refuses a query that does not parse before it reaches the server', async () => {
        await sockets.openAndWait();

        await expect(sockets.start('query {')).resolves.toMatchObject({
            ok: false,
            error: { code: 'graphql-query-syntax' },
        });
    });

    it('refuses variables that are no JSON object before they reach the server', async () => {
        await sockets.openAndWait();

        await expect(sockets.start('{ hello }', undefined, '[1]')).resolves.toMatchObject({
            ok: false,
            error: { code: 'graphql-variables-invalid' },
        });
    });

    /** A connection that dialled plain WebSocket speaks no GraphQL: the operation says so. */
    it('refuses an operation on a connection that is not a GraphQL one', async () => {
        await sockets.open({ transport: 'websocket', template: { url: sockets.server.url } });
        await vi.waitFor(
            () => {
                expect(sockets.states()).toContain('open');
            },
            { timeout: 5_000 },
        );

        await expect(sockets.start('{ hello }')).resolves.toMatchObject({
            ok: false,
            error: { code: 'graphql-connection-not-graphql' },
        });
    });

    it('has nothing to end on a connection that is not open', async () => {
        await expect(sockets.stopOperation(randomUUID())).resolves.toEqual({ ok: true, value: {} });
    });
});
