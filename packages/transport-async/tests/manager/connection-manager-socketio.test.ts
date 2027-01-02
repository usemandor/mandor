import { afterEach, describe, expect, it, vi } from 'vitest';

import { startSocketIoServer, type SocketIoServer } from '../support/socketio-server.js';
import { watchManager } from '../support/manager-watch.js';
import { waitFor } from '../support/wait-for.js';

/** The manager holds both transports behind the same port: nothing here names the client. */
describe('a connection that dials Socket.IO through the manager', () => {
    let server: SocketIoServer | undefined;

    afterEach(async () => {
        vi.useRealTimers();
        await server?.close();
        server = undefined;
    });

    it('opens, sends text, hears the echo and closes like any other connection', async () => {
        server = await startSocketIoServer();
        const watched = watchManager();

        await watched.manager.open({
            connectionId: 'gateway',
            transport: 'socketio',
            url: server.url,
        });

        expect(watched.states.map((push) => push.state)).toEqual(['connecting', 'open']);

        await watched.manager.send({
            connectionId: 'gateway',
            data: 'hola',
            event: 'chat:message',
            origin: 'Saludo',
        });

        await waitFor(() => {
            expect(
                watched.records.some(
                    (record) =>
                        record.direction === 'in' &&
                        record.data === 'hola' &&
                        record.event === 'chat:message',
                ),
            ).toBe(true);
        });
        expect(
            watched.records.some(
                (record) =>
                    record.direction === 'out' &&
                    record.event === 'chat:message' &&
                    record.origin === 'Saludo',
            ),
        ).toBe(true);

        await watched.manager.close({ connectionId: 'gateway' });

        expect(watched.states.at(-1)?.state).toBe('closed');
    });

    /** The server gets the value, and the timeline keeps the text the person wrote. */
    it('sends a payload written as JSON as its value, and records the text', async () => {
        server = await startSocketIoServer();
        const watched = watchManager();

        await watched.manager.open({
            connectionId: 'gateway',
            transport: 'socketio',
            url: server.url,
        });
        await watched.manager.send({
            connectionId: 'gateway',
            data: '{ "id": 1 }',
            event: 'order:created',
            json: true,
        });

        await waitFor(() => {
            expect(server?.receivedArgs()).toEqual([[{ id: 1 }]]);
            expect(watched.records.find((record) => record.direction === 'out')?.data).toBe(
                '{ "id": 1 }',
            );
        });
        await watched.manager.close({ connectionId: 'gateway' });
    });

    /** The timeline says how many arguments an event had when it was not one, so none is not lost. */
    it('records an event with no argument and one with several, each saying how many', async () => {
        server = await startSocketIoServer();
        const watched = watchManager();

        await watched.manager.open({
            connectionId: 'gateway',
            transport: 'socketio',
            url: server.url,
        });
        server.broadcast('ping-none');
        server.broadcast('order', 'created', { id: 1 });
        server.broadcast('plain', 'one');

        await waitFor(() => {
            expect(
                watched.records
                    .filter((record) => record.direction === 'in')
                    .map(({ args, data, event }) => ({ args, data, event })),
            ).toEqual([
                { args: 0, data: '', event: 'ping-none' },
                { args: 2, data: '["created",{"id":1}]', event: 'order' },
                { args: undefined, data: 'one', event: 'plain' },
            ]);
        });
        await watched.manager.close({ connectionId: 'gateway' });
    });

    it('refuses an open the server never answered, instead of leaving it waiting', async () => {
        const watched = watchManager();

        await expect(
            watched.manager.open({
                connectionId: 'gateway',
                transport: 'socketio',
                url: 'http://127.0.0.1:1',
            }),
        ).rejects.toThrow();
        expect(watched.states.map((push) => push.state)).toEqual(['connecting', 'error', 'closed']);
    });

    /** A retry that finds the server still down is one more attempt, not the last one. */
    it('keeps trying while the server is down, and joins again once it is back', async () => {
        server = await startSocketIoServer();
        const port = Number(new URL(server.url).port);
        const watched = watchManager({
            reconnect: { baseMs: 20, ceilingMs: 40, maxAttempts: Number.POSITIVE_INFINITY },
        });

        await watched.manager.open({
            connectionId: 'gateway',
            transport: 'socketio',
            url: server.url,
        });
        await server.close();

        await waitFor(() => {
            expect(watched.states.filter((push) => push.state === 'reconnecting')).toHaveLength(2);
        });
        server = await startSocketIoServer(port);

        await waitFor(() => {
            expect(watched.states.filter((push) => push.state === 'open')).toHaveLength(2);
        });
        watched.manager.disposeAll();
    });

    /** Closed before the namespace joined, the open must still answer, or its caller waits. */
    it('settles an open the user closed before it joined, and tries no other', async () => {
        server = await startSocketIoServer();
        const watched = watchManager();
        const opened = watched.manager.open({
            connectionId: 'gateway',
            transport: 'socketio',
            url: server.url,
        });

        await watched.manager.close({ connectionId: 'gateway' });

        await expect(opened).rejects.toThrow();
        expect(watched.states.map((push) => push.state)).toEqual([
            'connecting',
            'closing',
            'closed',
        ]);
    });

    /** `socket.emit('ping')`: the event travels alone, and the timeline reads it as one received bare. */
    it('emits a blank message with no argument, asking for an answer or not, and says so', async () => {
        server = await startSocketIoServer();
        const watched = watchManager();
        const ping = { connectionId: 'gateway', event: 'ping' };

        await watched.manager.open({
            connectionId: 'gateway',
            transport: 'socketio',
            url: server.url,
        });
        await watched.manager.send({ ...ping, data: '' });
        await watched.manager.send({
            ...ping,
            data: '  \n',
            json: true,
            expectAck: { timeoutMs: 5_000 },
        });
        // Spaces written as text are the text: they are the argument.
        await watched.manager.send({ ...ping, data: ' ' });

        await waitFor(() => {
            expect(server?.receivedArgs()).toHaveLength(3);
        });
        expect(server.receivedArgs()).toEqual([[], [], [' ']]);

        const sent = () => watched.records.filter((record) => record.direction === 'out');

        await waitFor(() => {
            expect(sent()).toHaveLength(3);
        });
        expect(sent().map((record) => record.args)).toEqual([0, 0, undefined]);

        await watched.manager.close({ connectionId: 'gateway' });
    });

    /** The protocol asks a socket its server disconnected not to come back by itself. */
    it('does not dial again a socket the server disconnected, and says it was the server', async () => {
        server = await startSocketIoServer();
        const watched = watchManager({
            reconnect: { baseMs: 5, ceilingMs: 10, maxAttempts: 5, spread: 0 },
        });

        await watched.manager.open({
            connectionId: 'gateway',
            transport: 'socketio',
            url: server.url,
        });
        server.kickClients();

        await waitFor(() => {
            expect(watched.states).toHaveLength(4);
        });
        expect(watched.states.slice(2)).toEqual([
            { connectionId: 'gateway', state: 'closed', byServer: true },
            {
                connectionId: 'gateway',
                state: 'closed',
                byServer: true,
                closure: { code: 1000, reason: 'io server disconnect' },
                reason: 'closed',
            },
        ]);
        expect(server.accepted()).toBe(1);
        watched.manager.disposeAll();
    });
});
