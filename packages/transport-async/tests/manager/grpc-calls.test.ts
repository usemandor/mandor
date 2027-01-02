import { describe, expect, it, vi } from 'vitest';

import { ConnectionManagerError } from '../../src/manager/connection-manager-error.js';
import { GrpcCalls } from '../../src/manager/grpc-calls.js';
import type { LiveConnection } from '../../src/manager/live-connection.js';
import { OperationError } from '../../src/manager/operation-error.js';
import { opened, useLiveGrpc } from '../support/live-grpc.js';
import { call, echoing, told } from '../support/managed-grpc.js';

useLiveGrpc();

const NAMED = { connectionId: 'service', callId: 'one' };

function holding(connection?: LiveConnection): GrpcCalls {
    return new GrpcCalls((connectionId) => {
        if (connection === undefined) {
            throw new ConnectionManagerError('call a method', connectionId);
        }

        return connection;
    });
}

describe('the calls a manager answers for (GrpcCalls)', () => {
    it('throws at once for the channel of a connection it does not hold', () => {
        expect(() => holding().channel('service')).toThrow(ConnectionManagerError);
    });

    it('rejects, and never throws, what is asked of a connection it does not hold', async () => {
        const calls = holding();
        const asked = [
            calls.start(call('Chat')),
            calls.send({ ...NAMED, message: '{}' }),
            calls.end(NAMED),
            calls.cancel(NAMED),
            calls.cancelAll('service'),
        ];

        for (const each of asked) {
            await expect(each).rejects.toThrow(ConnectionManagerError);
        }
    });

    it('hands the open channel of its connection, and starts calls on it', async () => {
        const { url } = await echoing();
        const { connection, records } = await opened(url);
        const calls = holding(connection);

        await calls.start(call('Chat'));
        await calls.send({ ...NAMED, message: '{"text":"a"}' });
        await calls.end(NAMED);

        expect(calls.channel('service')).toBe(connection.client.grpc);
        expect(told(records)).toContain('start');
    });

    it('rejects what is asked of a call that is over', async () => {
        const { url } = await echoing();
        const { connection } = await opened(url);
        const calls = holding(connection);

        await expect(calls.send({ ...NAMED, message: '{}' })).rejects.toThrow(OperationError);
        await expect(calls.end(NAMED)).rejects.toThrow('call-ended');
        await expect(calls.cancel(NAMED)).rejects.toThrow('call-ended');
    });

    it('says every call cancelled before it answers, and that none is left', async () => {
        const { url } = await echoing();
        const { connection, records } = await opened(url, 100);
        const calls = holding(connection);
        const whenCallsEnd = vi.fn();

        connection.whenCallsEnd = whenCallsEnd;
        await calls.start(call('Chat'));
        await calls.cancelAll('service');

        expect(told(records)).toEqual(['start', 'end']);
        expect(whenCallsEnd).toHaveBeenCalled();
    });
});
