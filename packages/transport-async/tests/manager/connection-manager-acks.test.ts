import { afterEach, describe, expect, it, vi } from 'vitest';

import { cancelAcks, emissionOf, recordReply, settleAck } from '../../src/manager/ack-waiting.js';
import { SocketIoSendError } from '../../src/client/socketio-send-error.js';
import { ackBookOf, armedAck } from '../support/ack-book.js';
import { startSocketIoServer, type SocketIoServer } from '../support/socketio-server.js';
import { watchManager } from '../support/manager-watch.js';
import { waitFor } from '../support/wait-for.js';

/**
 * An emission that asks for an answer is linked to whatever comes back: two entries of the
 * timeline, one identifier, and a wait that never stays open past its own time.
 */
describe('the book of open waits', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    /** The record stays the text that was written: only what the client sends learns the mark. */
    it('hands the json mark of an emission to the client, and not to the timeline', () => {
        const { connection } = ackBookOf();
        const request = { connectionId: 'gateway', data: '{"id":1}', event: 'chat:message' };
        const marked = emissionOf(connection, { ...request, json: true });
        const asked = emissionOf(connection, {
            ...request,
            json: true,
            expectAck: { timeoutMs: 1_000 },
        });
        const plain = emissionOf(connection, request);

        expect(marked.send).toEqual({ event: 'chat:message', json: true });
        expect(asked.send).toMatchObject({ event: 'chat:message', json: true });
        expect(plain.send).toEqual({ event: 'chat:message' });
        expect(marked.record).not.toHaveProperty('json');
        expect(marked.record.data).toBe('{"id":1}');
    });

    it('closes a wait on its own when the timeout runs out', () => {
        vi.useFakeTimers();
        const { connection, recorded } = ackBookOf();

        armedAck(connection, {
            connectionId: 'gateway',
            data: 'hola',
            event: 'chat:message',
            expectAck: { timeoutMs: 1_000 },
        });
        expect(connection.acks.size).toBe(1);

        vi.advanceTimersByTime(1_001);

        expect(connection.acks.size).toBe(0);
        expect(recorded).toHaveLength(1);
    });

    it('records an answer that names no wait it holds, without a time', () => {
        const { connection, recorded } = ackBookOf();

        armedAck(connection, {
            connectionId: 'gateway',
            data: 'hola',
            expectAck: { timeoutMs: 5_000 },
        });
        const record = recordReply(connection, {
            data: 'stranger',
            event: 'chat:message',
            replyTo: 'ack-gateway-9',
        });

        expect(record.replyTo).toBe('ack-gateway-9');
        expect(record.elapsedMs).toBeUndefined();
        expect(recorded).toHaveLength(0);

        const nameless = recordReply(connection, { data: 'hola', event: 'chat:message' });

        expect(nameless.replyTo).toBeUndefined();
        expect(nameless.elapsedMs).toBeUndefined();
    });

    it('answers how long the answer took, and forgets the wait', () => {
        const { connection } = ackBookOf();

        armedAck(connection, {
            connectionId: 'gateway',
            data: 'hola',
            event: 'chat:message',
            expectAck: { timeoutMs: 5_000 },
        });
        const elapsed = settleAck(connection, 'ack-gateway-1');

        expect(elapsed).toBeGreaterThanOrEqual(0);
        expect(settleAck(connection, 'ack-gateway-1')).toBeUndefined();
    });

    it('forgets every wait when the connection goes away', () => {
        const { connection } = ackBookOf();

        armedAck(connection, {
            connectionId: 'gateway',
            data: 'hola',
            expectAck: { timeoutMs: 5_000 },
        });
        cancelAcks(connection);

        expect(connection.acks.size).toBe(0);
        expect(settleAck(connection, 'ack-gateway-1')).toBeUndefined();
    });
});

describe('a send that waits for an ack', () => {
    let server: SocketIoServer | undefined;

    afterEach(async () => {
        vi.useRealTimers();
        await server?.close();
        server = undefined;
    });

    it(
        'names the emission and links the reply it gets back, with the time it took',
        { timeout: 45_000 },
        async () => {
            server = await startSocketIoServer();
            const watched = watchManager();

            await watched.manager.open({
                connectionId: 'gateway',
                transport: 'socketio',
                url: server.url,
            });

            await watched.manager.send({
                connectionId: 'gateway',
                data: 'hola',
                event: 'chat:message',
                expectAck: { timeoutMs: 5_000 },
            });

            await waitFor(() => {
                expect(watched.records.some((record) => record.replyTo !== undefined)).toBe(true);
            });

            const emission = watched.records.find(
                (record) => record.direction === 'out' && record.id !== undefined,
            );
            const reply = watched.records.find((record) => record.replyTo !== undefined);

            expect(emission).toBeDefined();
            expect(reply?.replyTo).toBe(emission?.id);
            expect(reply?.data).toBe('hola');
            expect(typeof reply?.elapsedMs).toBe('number');
            expect(watched.records.some((record) => record.timedOut === true)).toBe(false);

            await watched.manager.close({ connectionId: 'gateway' });
        },
    );

    /** The callback ran with nothing in it: the server did answer, and the wait is not a fault. */
    it(
        'an empty answer settles the wait, with no data and no fault',
        { timeout: 45_000 },
        async () => {
            server = await startSocketIoServer();
            const watched = watchManager();

            await watched.manager.open({
                connectionId: 'gateway',
                transport: 'socketio',
                url: server.url,
            });

            server.ackEmpty('quiet:event');
            await watched.manager.send({
                connectionId: 'gateway',
                data: 'hola',
                event: 'quiet:event',
                expectAck: { timeoutMs: 5_000 },
            });

            await waitFor(() => {
                expect(watched.records.some((record) => record.replyTo !== undefined)).toBe(true);
            });

            const emission = watched.records.find(
                (record) => record.direction === 'out' && record.id !== undefined,
            );
            const reply = watched.records.find((record) => record.replyTo !== undefined);

            expect(reply).toMatchObject({ args: 0, data: '', replyTo: emission?.id });
            expect(typeof reply?.elapsedMs).toBe('number');
            expect(reply?.timedOut).toBeUndefined();
            expect(reply?.lateReply).toBeUndefined();

            await watched.manager.close({ connectionId: 'gateway' });
        },
    );

    it('closes the wait as a fault when no answer comes in time', { timeout: 45_000 }, async () => {
        server = await startSocketIoServer();
        const watched = watchManager();

        await watched.manager.open({
            connectionId: 'gateway',
            transport: 'socketio',
            url: server.url,
        });

        server.ignore('silent:event');

        // A name the echo never answers: the wait runs out on its own.
        await watched.manager.send({
            connectionId: 'gateway',
            data: 'hola',
            event: 'silent:event',
            expectAck: { timeoutMs: 50 },
        });

        await waitFor(() => {
            expect(watched.records.some((record) => record.timedOut === true)).toBe(true);
        });

        const emission = watched.records.find(
            (record) => record.direction === 'out' && record.id !== undefined,
        );
        const timeout = watched.records.find((record) => record.timedOut === true);

        expect(timeout?.replyTo).toBe(emission?.id);
        expect(timeout?.data).toBe('');

        await watched.manager.close({ connectionId: 'gateway' });
    });

    /** The person ended the line, and nobody knows whether the server did what it was asked. */
    it.each(['close', 'open again'] as const)(
        'says the outcome of a pending answer is unknown on a %s',
        { timeout: 45_000 },
        async (ending) => {
            server = await startSocketIoServer();

            const watched = watchManager();
            const target = { connectionId: 'gateway', transport: 'socketio', url: server.url };
            const endings = {
                close: () => watched.manager.close({ connectionId: 'gateway' }),
                'open again': () => watched.manager.open({ ...target, transport: 'socketio' }),
            };

            await watched.manager.open({ ...target, transport: 'socketio' });
            server.ignore('silent:event');
            await watched.manager.send({
                connectionId: 'gateway',
                data: 'hola',
                event: 'silent:event',
                expectAck: { timeoutMs: 30_000 },
            });
            await endings[ending]();

            const emission = watched.records.find((record) => record.id !== undefined);

            expect(watched.records.filter((record) => record.lost === true)).toMatchObject([
                { direction: 'in', replyTo: emission?.id },
            ]);
            watched.manager.disposeAll();
        },
    );

    it('leaves no wait behind for an emission that never left', { timeout: 45_000 }, async () => {
        server = await startSocketIoServer();
        const watched = watchManager();

        await watched.manager.open({
            connectionId: 'gateway',
            transport: 'socketio',
            url: server.url,
        });
        server.ignore('silent:event');

        // Socket.IO has no unnamed emission: this one is refused before it leaves.
        await expect(
            watched.manager.send({
                connectionId: 'gateway',
                data: 'hola',
                expectAck: { timeoutMs: 20 },
            }),
        ).rejects.toBeInstanceOf(SocketIoSendError);
        await watched.manager.send({
            connectionId: 'gateway',
            data: 'hola',
            event: 'silent:event',
            expectAck: { timeoutMs: 60 },
        });

        await waitFor(() => {
            const emission = watched.records.find((record) => record.id !== undefined);

            expect(emission).toBeDefined();
            expect(watched.records.some((record) => record.replyTo === emission?.id)).toBe(true);
        });
        expect(watched.records.filter((record) => record.timedOut === true)).toHaveLength(1);

        await watched.manager.close({ connectionId: 'gateway' });
    });
});
