import { randomUUID } from 'node:crypto';

import { limitsInForce, setLimitsInForce } from '@mandor/host/testing';
import { CHANNELS, type Result } from '@mandor/ipc';
import type { GraphqlSchemaCache } from '@mandor/schema';
import {
    ConnectionManager,
    ConnectionManagerError,
    OperationError,
    WsClientError,
} from '@mandor/transport-async';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    startScriptedServer,
    type ScriptedServer,
} from '../../../../../../packages/transport-async/tests/support/graphql-scripted-server.js';

import { startGraphqlSockets, type GraphqlSockets } from './support/graphql-sockets.js';
import { startScriptSockets } from './support/script-sockets.js';

let sockets: GraphqlSockets;

beforeEach(async () => {
    sockets = await startGraphqlSockets();
});

afterEach(async () => {
    setLimitsInForce(null);
    await sockets.close();
    await sockets.stop();
});

function asked(url: string) {
    return { connectionId: 'echo', workspaceId: 'payments', environmentId: 'local', url };
}

function introspect(url = sockets.server.url): Promise<Result<GraphqlSchemaCache>> {
    return sockets.ipc.call(CHANNELS.wsGraphqlIntrospect, asked(url)) as Promise<
        Result<GraphqlSchemaCache>
    >;
}

function kept(url = sockets.server.url): Promise<Result<GraphqlSchemaCache | null>> {
    return sockets.ipc.call(CHANNELS.wsGraphqlSchemaRead, asked(url)) as Promise<
        Result<GraphqlSchemaCache | null>
    >;
}

describe('asking an open GraphQL socket for its schema', () => {
    it('has nothing to read until the schema was asked for', async () => {
        await expect(kept()).resolves.toEqual({ ok: true, value: null });
    });

    it('keeps the schema under the server the connection dials, and returns it', async () => {
        await sockets.openAndWait();

        const answer = await introspect();

        expect(answer).toMatchObject({
            ok: true,
            value: { key: expect.stringMatching(/^[0-9a-f]{64}$/) as string },
        });
        expect(JSON.stringify(answer)).toContain('"hello"');
        await expect(kept()).resolves.toEqual(answer);
    });

    /** The smallest answer is past a limit of nothing: what rules is the setting, read on asking. */
    it('keeps no schema past the limit the person chose', async () => {
        await sockets.openAndWait();
        setLimitsInForce({ ...limitsInForce(), schemaMb: 0 });

        await expect(introspect()).resolves.toMatchObject({
            ok: false,
            error: { code: 'graphql-schema-too-large' },
        });
        await expect(kept()).resolves.toEqual({ ok: true, value: null });
    });

    /** The connection dials what the script chose: the schema is kept under that same server. */
    it('keeps the schema under the server a script pointed the connection at', async () => {
        const source = `mandor.variables.set("server", "${sockets.server.url}");`;

        await sockets.open({
            transport: 'graphql',
            template: { url: '{{server}}' },
            scripts: { onBeforeConnect: { source } },
        });
        await vi.waitFor(() => {
            expect(sockets.states()).toContain('open');
        });

        const answer = await introspect('{{server}}');

        expect(answer.ok).toBe(true);
        await expect(kept()).resolves.toEqual(answer);
    });

    it('says the server did not answer in time when it lets the question wait', async () => {
        await sockets.openAndWait();
        vi.spyOn(ConnectionManager.prototype, 'startOperation').mockRejectedValueOnce(
            new OperationError('timeout'),
        );

        await expect(introspect()).resolves.toMatchObject({
            ok: false,
            error: { code: 'request-timeout' },
        });
        await expect(kept()).resolves.toEqual({ ok: true, value: null });
    });

    /**
     * The question is the app's, not the person's: the timeline is for what they send and what
     * comes back. The timeline fills in batches, apart from the state of the socket: the test waits
     * for the greeting to show, and for an operation sent behind the question, which shows only
     * after every frame the question could have left.
     */
    it('leaves no frame on the timeline of the connection', async () => {
        const marker = randomUUID();

        await sockets.openAndWait();
        await vi.waitFor(() => {
            expect(
                sockets
                    .frames()
                    .some(
                        (frame) =>
                            frame.direction === 'in' && frame.data.includes('connection_ack'),
                    ),
            ).toBe(true);
        });

        const before = sockets.frames().length;

        await introspect();
        await sockets.start('{ hello }', marker);
        await vi.waitFor(() => {
            expect(
                sockets
                    .frames()
                    .some((frame) => frame.direction === 'in' && frame.data.includes('world')),
            ).toBe(true);
        });

        expect(
            sockets
                .frames()
                .slice(before)
                .every((frame) => frame.data.includes(marker)),
        ).toBe(true);
        expect(JSON.stringify(sockets.window.sent)).not.toContain('__schema');
    });

    /**
     * Main can hold a socket that is between two of them, or that drops while the question is
     * out: there is nobody to ask either way, and the window says to connect, not that a send failed.
     */
    it.each([
        ['dropped while the question was out', new OperationError('connection-lost')],
        ['waiting to dial again', new WsClientError('send', 'reconnecting')],
        ['let go of', new ConnectionManagerError('start an operation', 'echo')],
    ])('says to connect first when the socket was %s', async (_, refusal) => {
        await sockets.openAndWait();
        vi.spyOn(ConnectionManager.prototype, 'startOperation').mockRejectedValueOnce(refusal);

        await expect(introspect()).resolves.toMatchObject({
            ok: false,
            error: { code: 'graphql-schema-closed' },
        });
    });

    it('says the connection speaks no GraphQL when it does not', async () => {
        await sockets.openAndWait();
        vi.spyOn(ConnectionManager.prototype, 'startOperation').mockRejectedValueOnce(
            new OperationError('connection-not-graphql'),
        );

        await expect(introspect()).resolves.toMatchObject({
            ok: false,
            error: { code: 'graphql-connection-not-graphql' },
        });
    });

    /** The window says what to do about it: the schema is asked over the open connection. */
    it('says to connect first when the socket is not open', async () => {
        await expect(introspect()).resolves.toMatchObject({
            ok: false,
            error: { code: 'graphql-schema-closed' },
        });
        await expect(kept()).resolves.toEqual({ ok: true, value: null });
    });
});

describe('a server that refuses the introspection query', () => {
    let refusing: ScriptedServer;

    beforeEach(async () => {
        refusing = await startScriptedServer('graphql-transport-ws', (socket) => {
            socket.on('message', (raw: Buffer) => {
                const frame = JSON.parse(raw.toString('utf8')) as { type: string; id?: string };

                if (frame.type === 'connection_init') {
                    socket.send(JSON.stringify({ type: 'connection_ack' }));
                }

                if (frame.type === 'subscribe') {
                    socket.send(
                        JSON.stringify({
                            type: 'error',
                            id: frame.id,
                            payload: [{ message: 'introspection is turned off' }],
                        }),
                    );
                }
            });
        });
    });

    afterEach(async () => {
        await refusing.close();
    });

    it('says what the server said, and keeps nothing', async () => {
        const own = await startScriptSockets();

        try {
            await own.open({ transport: 'graphql', template: { url: refusing.url } });
            await vi.waitFor(
                () => {
                    expect(own.states()).toContain('open');
                },
                { timeout: 5_000 },
            );

            await expect(
                own.ipc.call(CHANNELS.wsGraphqlIntrospect, {
                    ...asked(refusing.url),
                }),
            ).resolves.toMatchObject({
                ok: false,
                error: { code: 'graphql-introspection', message: 'introspection is turned off' },
            });
            await expect(
                own.ipc.call(CHANNELS.wsGraphqlSchemaRead, asked(refusing.url)),
            ).resolves.toEqual({ ok: true, value: null });
        } finally {
            await own.stop();
        }
    });
});
