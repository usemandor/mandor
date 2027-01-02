import { afterEach, describe, expect, it } from 'vitest';

import { startSocketIoServer } from '../../../../../../packages/transport-async/tests/support/socketio-server.js';
import { startStallingRelay } from '../../../../../../packages/transport-async/tests/support/stalling-relay.js';
import { verdictOf } from '../../../../src/mcp/connection-test/verdict.js';
import { watchedSocket } from '../../../../src/mcp/connection-test/watched-socket.js';

const ID = 'gateway';
const closers: (() => Promise<void>)[] = [];

afterEach(async () => {
    for (const close of closers.splice(0).reverse()) {
        await close();
    }
});

describe('a socket under test whose connection drops', () => {
    it('says on its frame that a message never left, and the test fails for it', async () => {
        const server = await startSocketIoServer();
        const relay = await startStallingRelay(server.url);
        const socket = watchedSocket(Date.now(), () => undefined);

        closers.push(
            () => server.close(),
            () => relay.close(),
            () => socket.close(ID),
        );

        const { signal } = new AbortController();

        await socket.dial(
            {
                connectionId: ID,
                engineTransport: 'polling-only',
                transport: 'socketio',
                url: relay.url,
            },
            signal,
        );
        relay.stall();
        await socket.manager.send({ connectionId: ID, data: 'carried', event: 'light' });
        await socket.manager.send({ connectionId: ID, data: 'behind', event: 'light' });
        relay.cut();
        await socket.until(() => false, signal);

        const [carried, behind] = socket.frames;

        expect(socket.frames).toHaveLength(2);
        expect(carried).not.toHaveProperty('unsent');
        expect(behind).toMatchObject({ data: 'behind', unsent: true });
        expect(JSON.stringify(socket.frames)).not.toContain('sendId');
        expect(
            verdictOf({
                broken: false,
                cutShort: false,
                dropped: false,
                missed: false,
                notOk: false,
                notes: [],
                opened: true,
                refused: false,
                sent: [],
                unacked: socket.unacked(),
                unfinished: false,
                unjudged: false,
                unpublished: false,
                unsubscribed: false,
                unsent: socket.unsent(),
            }),
        ).toMatchObject({ failure: 'send', passed: false });
    });
});
