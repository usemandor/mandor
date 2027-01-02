import { MessageError } from '@mandor/grpc';
import { describe, expect, it, vi } from 'vitest';

import type { AsyncClient } from '../../src/client/async-client.js';
import { WsClientError } from '../../src/client/ws-client-error.js';
import { GrpcDownError } from '../../src/grpc/grpc-down-error.js';
import {
    cancelCall,
    cancelCalls,
    cutDroppedCalls,
    endSending,
    grpcChannelOf,
    sendOnCall,
    startCall,
} from '../../src/manager/call-operations.js';
import { OperationError } from '../../src/manager/operation-error.js';
import { opened, unopened } from '../support/live-grpc.js';
import { call, echoing, told } from '../support/managed-grpc.js';
import { waitFor } from '../support/wait-for.js';

describe('the channel of a connection (grpcChannelOf)', () => {
    it('is refused to a connection that is not gRPC', () => {
        const { connection } = unopened({ transport: 'websocket', url: 'ws://127.0.0.1:1' });

        expect(() => grpcChannelOf(connection)).toThrow(OperationError);
    });

    it('is refused while the connection is not open', () => {
        const { connection } = unopened();

        expect(() => grpcChannelOf(connection)).toThrow(WsClientError);
    });
});

describe('the calls of an open connection', () => {
    it('neither books nor records a call whose first message the contract cannot take', async () => {
        const { url } = await echoing();
        const { connection, records } = await opened(url);

        expect(() => {
            startCall(connection, call('Unary', 'one', '{"nope":1}'));
        }).toThrow(MessageError);
        expect(connection.calls.size).toBe(0);
        expect(records).toEqual([]);
    });

    it('lets a call go with its end, and says when the last one went', async () => {
        const { url } = await echoing();
        const { connection, records } = await opened(url);
        const whenCallsEnd = vi.fn();

        connection.whenCallsEnd = whenCallsEnd;
        startCall(connection, call('Unary', 'one', '{"text":"a"}'));
        startCall(connection, call('Chat', 'two'));
        await waitFor(() => {
            expect(told(records)).toContain('end');
        });

        expect(whenCallsEnd).not.toHaveBeenCalled();
        cancelCall(connection, 'two');
        await waitFor(() => {
            expect(whenCallsEnd).toHaveBeenCalledTimes(1);
        });
        expect(connection.calls.size).toBe(0);
    });

    it('writes no line for headers that carry no metadata', async () => {
        const { url } = await echoing();
        const { connection, records } = await opened(url);
        const start = vi.spyOn(grpcChannelOf(connection), 'call');

        startCall(connection, call('Chat'));
        await start.mock.calls[0]?.[0].onReport({ kind: 'metadata', metadata: [] });

        expect(start).toHaveBeenCalledTimes(1);
        expect(records.map(({ grpc }) => grpc?.frame)).toEqual(['start']);
    });

    it('takes nothing more for a call that is over', async () => {
        const { url } = await echoing();
        const { connection } = await opened(url);

        for (const ask of [
            () => {
                sendOnCall(connection, { connectionId: 'service', callId: 'gone', message: '{}' });
            },
            () => {
                endSending(connection, 'gone');
            },
            () => {
                cancelCall(connection, 'gone');
            },
        ]) {
            expect(ask).toThrow('call-ended');
        }
    });

    it('says the half-close after what was sent before it, and once', async () => {
        const { url } = await echoing();
        const { connection, records } = await opened(url);

        startCall(connection, call('Chat'));
        sendOnCall(connection, { connectionId: 'service', callId: 'one', message: '{"text":"a"}' });
        endSending(connection, 'one');
        endSending(connection, 'one');
        await waitFor(() => {
            expect(told(records)).toContain('end');
        });
        const said = told(records);

        expect(said.filter((each) => each === 'half-close')).toHaveLength(1);
        expect(said.indexOf('message out')).toBeLessThan(said.indexOf('half-close'));
    });

    it('says no half-close of a call that takes no more messages', async () => {
        const { url } = await echoing();
        const { connection, records } = await opened(url);

        startCall(connection, call('Unary', 'one', '{"text":"a"}'));
        endSending(connection, 'one');
        await waitFor(() => {
            expect(told(records)).toContain('end');
        });

        expect(told(records)).not.toContain('half-close');
    });

    it('gives up a waiting call as cancelled, with what it never sent as unsent', async () => {
        const { url } = await echoing(undefined, { 'grpc.max_concurrent_streams': 1 });
        const { connection, records } = await opened(url);

        startCall(connection, call('Chat', 'first'));
        await waitFor(() => {
            expect(told(records, 'first')).toEqual(['start']);
        });
        startCall(connection, call('Chat', 'one', '{"text":"a"}'));
        cancelCalls(connection);

        expect(told(records)).toEqual(['waiting', 'message out', 'end']);
        expect(
            records.find(({ data, grpc }) => grpc?.callId === 'one' && data !== ''),
        ).toMatchObject({ unsent: true });
        expect(records.at(-1)?.grpc?.status).toMatchObject({ name: 'CANCELLED', source: 'client' });
        expect(connection.calls.size).toBe(0);
    });

    it('gives up as lost the calls of the line that dropped, with its words, and no other', async () => {
        const { url } = await echoing();
        const { connection, records } = await opened(url);
        const earlier: AsyncClient = { ...connection.client, dispose: vi.fn() };

        startCall(connection, call('Chat', 'one'));
        startCall(connection, call('Chat', 'older'));
        const older = connection.calls.get('older');

        if (older !== undefined) {
            older.line = earlier;
        }

        connection.lastError = new GrpcDownError('lost', 'read ECONNRESET');
        cutDroppedCalls(connection);

        expect(told(records)).toEqual(['start', 'lost']);
        expect(told(records, 'older')).toEqual(['start']);
        expect(records.at(-1)?.grpc?.status).toEqual({
            code: 14,
            name: 'UNAVAILABLE',
            message: 'read ECONNRESET',
            source: 'client',
        });
        expect([...connection.calls.keys()]).toEqual(['older']);
    });

    it('leaves in flight the calls of a server that only said goodbye', async () => {
        const { url } = await echoing();
        const { connection, records } = await opened(url);

        startCall(connection, call('Chat'));
        connection.lastError = new GrpcDownError('goaway', 'going away');
        cutDroppedCalls(connection);

        expect(told(records)).toEqual(['start']);
        expect(connection.calls.size).toBe(1);
    });
});
