import { afterEach, describe, expect, it } from 'vitest';

import { startSocketIoServer, type SocketIoServer } from '../support/socketio-server.js';
import { startSocketIoV2Server, type SocketIoV2Server } from '../support/socketio-v2-server.js';
import { openedSocketIoClient, watchSocketIoClient } from '../support/socketio-client-watch.js';
import { waitFor } from '../support/wait-for.js';

/** What a Socket.IO event is made of is its name and any number of arguments, not one payload. */
describe('the arguments an event of a Socket.IO server arrives with', () => {
    let server: SocketIoServer | undefined;
    let old: SocketIoV2Server | undefined;

    afterEach(async () => {
        await server?.close();
        await old?.close();
        server = undefined;
        old = undefined;
    });

    async function listening() {
        server = await startSocketIoServer();

        return openedSocketIoClient(watchSocketIoClient(server.url));
    }

    it('reports an event that carries no argument as an empty one, and says so', async () => {
        const { client, seen } = await listening();

        server?.broadcast('ping-none');

        await waitFor(() => {
            expect(seen.messages).toHaveLength(1);
        });
        expect(seen.messages[0]).toEqual({ kind: 'text', data: '', event: 'ping-none', args: 0 });
        client.dispose();
    });

    it('reports an event that carries one argument as the one payload it has', async () => {
        const { client, seen } = await listening();

        server?.broadcast('order', { id: 1 });

        await waitFor(() => {
            expect(seen.messages).toHaveLength(1);
        });
        expect(seen.messages[0]).toEqual({ kind: 'text', data: '{"id":1}', event: 'order' });
        expect(seen.messages[0]).not.toHaveProperty('args');
        client.dispose();
    });

    it('reports an event that carries several arguments as the list of them', async () => {
        const { client, seen } = await listening();

        server?.broadcast('order', 'created', { id: 1 }, 3, null);

        await waitFor(() => {
            expect(seen.messages).toHaveLength(1);
        });
        expect(seen.messages[0]).toEqual({
            kind: 'text',
            data: '["created",{"id":1},3,null]',
            event: 'order',
            args: 4,
        });
        client.dispose();
    });

    it('shows the bytes inside a list as their size, never as text', async () => {
        const { client, seen } = await listening();

        server?.broadcast('blob', 'name', Buffer.from([1, 2, 3]));

        await waitFor(() => {
            expect(seen.messages).toHaveLength(1);
        });
        expect(seen.messages[0]).toEqual({
            kind: 'text',
            data: '["name","[binary · 3 bytes]"]',
            event: 'blob',
            args: 2,
        });
        client.dispose();
    });

    /** The list of numbers a JSON would make of the bytes is several times their size. */
    it('takes a file inside an object for its own size, not for how it would be written', async () => {
        server = await startSocketIoServer();
        const { client, seen } = await openedSocketIoClient(
            watchSocketIoClient(server.url, {
                engineTransport: 'websocket-only',
                maximumPayloadBytes: 1_024,
            }),
        );

        server.broadcast('small', { file: Buffer.alloc(600, 200) });

        await waitFor(() => {
            expect(seen.messages).toHaveLength(1);
        });
        expect(seen.messages[0]).toEqual({
            kind: 'text',
            data: '{"file":"[binary · 600 bytes]"}',
            event: 'small',
        });

        server.broadcast('big', { file: Buffer.alloc(4_096, 200) });

        await waitFor(() => {
            expect(seen.states.at(-1)).toBe('closed');
        });
        expect(seen.messages).toHaveLength(1);
        client.dispose();
    });

    /** The callback at the end is the server asking for an answer: it is not data of the event. */
    it('leaves the callback the server asks an answer with out of the arguments', async () => {
        const { client, seen } = await listening();

        server?.ask('empty');
        server?.ask('single', { id: 1 });
        server?.ask('several', 'a', 'b');

        await waitFor(() => {
            expect(seen.messages).toHaveLength(3);
        });
        expect(seen.messages).toEqual([
            { kind: 'text', data: '', event: 'empty', args: 0 },
            { kind: 'text', data: '{"id":1}', event: 'single' },
            { kind: 'text', data: '["a","b"]', event: 'several', args: 2 },
        ]);
        client.dispose();
    });

    it('reports the same of a v2 server: no argument, and several', async () => {
        old = await startSocketIoV2Server();

        const { client, seen } = await openedSocketIoClient(
            watchSocketIoClient(old.url, { engineTransport: 'websocket-only', version: 'v2' }),
        );

        old.push('ping-none');
        old.push('order', 'created', { id: 1 });

        await waitFor(() => {
            expect(seen.messages).toHaveLength(2);
        });
        expect(seen.messages).toEqual([
            { kind: 'text', data: '', event: 'ping-none', args: 0 },
            { kind: 'text', data: '["created",{"id":1}]', event: 'order', args: 2 },
        ]);
        client.dispose();
    });
});
