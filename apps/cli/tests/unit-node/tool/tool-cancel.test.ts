// Ctrl+C is the signal of the program: what a tool has under way has to end with it.
import { readdir } from 'node:fs/promises';
import { createServer, type Server, type Socket } from 'node:net';
import { dirname } from 'node:path';

import { listOrigins } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startEchoServer } from '../../../../../packages/transport-async/tests/support/echo-server.js';
import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { userDataOf } from '../../../src/repos/known-repos.js';
import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { type ConnectionFixture, startConnectionFixture } from '../support/connection-fixture.js';
import { runTool, type ToolRun } from '../support/tool-run.js';

/** A host that takes a connection and never says a word. */
type Mute = { url: string; taken: () => number; close: () => Promise<void> };

async function muteHost(): Promise<Mute> {
    const sockets = new Set<Socket>();
    let taken = 0;
    const server: Server = createServer((socket) => {
        taken += 1;
        sockets.add(socket);
        socket.on('data', () => undefined);
        socket.on('error', () => undefined);
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;

    return {
        url: `https://127.0.0.1:${String(port)}/team.git`,
        taken: () => taken,
        close: async () => {
            for (const socket of sockets) {
                socket.destroy();
            }

            await new Promise((resolve) => server.close(resolve));
        },
    };
}

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(async () => {
    await fixture.stop();
});

/** Cuts the run once `under` says what it sends is under way, as Ctrl+C would then. */
async function cutOnce(args: readonly string[], under: () => boolean, appData: string) {
    const controller = new AbortController();
    const running = runTool(appData, args, { signal: controller.signal });
    let early: ToolRun | null = null;

    void running.then((run) => (early = run));
    await expect.poll(() => under() || early !== null, { timeout: 15_000 }).toBe(true);
    expect(early, 'it ended before it could be cut').toBeNull();
    controller.abort();

    return running;
}

describe('cutting a tool', () => {
    it('hangs up the request in flight and exits 130', async () => {
        await seedOrders(fixture);
        await fixture.request('orders/slow', { name: 'Slow', url: '{{baseUrl}}/slow' });
        const run = await cutOnce(
            ['send_request', '{"id":"payments/orders/slow"}', '--allow-execute'],
            () => fixture.received.length === 1,
            fixture.appData,
        );

        expect(run.code, run.err).toBe(EXIT_CODE.cancelled);
        await expect.poll(() => fixture.dropped).toEqual(['/slow']);
    });

    it('stops waiting for the clone of an origin, leaving no folder or entry', async () => {
        const host = await muteHost();
        const userData = userDataOf(fixture.appData, 'request');

        const run = await cutOnce(
            ['add_origin', JSON.stringify({ app: 'request', name: 'Team', url: host.url })],
            () => host.taken() === 1,
            fixture.appData,
        );

        expect(run.code, run.err).toBe(EXIT_CODE.cancelled);
        expect((await listOrigins(userData)).map(({ name }) => name)).toEqual(['Local']);
        expect((await readdir(dirname(fixture.root))).toSorted()).toEqual([
            'app-data',
            'realtime',
            'request',
        ]);
        await host.close();
    });

    it('starts nothing once cut', async () => {
        const run = await runTool(
            fixture.appData,
            ['create_collection', '{"workspace":"payments","name":"Late"}'],
            { signal: AbortSignal.abort() },
        );

        expect(run.code).toBe(EXIT_CODE.cancelled);
        expect(run.err).toContain('Cancelled');
        expect(run.out).toBe('');
    });
});

describe('cutting a test of a connection', () => {
    let chat: ConnectionFixture;

    beforeEach(async () => {
        chat = await startConnectionFixture();
    });

    afterEach(async () => {
        await chat.stop();
    });

    it('closes the socket it opened, answers what it heard and exits 130', async () => {
        const server = await startEchoServer();

        await chat.connection('quiet', { url: server.url });
        const hello = await chat.saved('hello', 'message', {
            payload: 'hello',
            payloadType: 'text',
        });
        const input = {
            id: 'chat/quiet',
            send: [hello],
            waitFor: { messages: 2 },
            timeoutMs: 60_000,
        };
        const run = await cutOnce(
            ['test_connection', JSON.stringify(input), '--allow-execute'],
            // The server holds the socket before the client reads it as open; a message that
            // arrived left through an open one.
            () => server.received().length === 1,
            chat.cli.appData,
        );

        expect(run.code, run.err).toBe(EXIT_CODE.cancelled);
        expect(JSON.parse(run.out)).toMatchObject({ ended: 'cancelled', opened: true });
        await expect.poll(() => server.live()).toBe(0);
        await server.close();
    });
});
