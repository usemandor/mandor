import { constants } from 'node:http2';

import { CallClosedError, MessageError } from '@mandor/grpc';
import { describe, expect, it } from 'vitest';

import { ECHO } from '../../../grpc/tests/support/echo-contract.js';
import { ECHOING } from '../../../grpc/tests/support/echo-handlers.js';
import { frameOf, reply, startRawServer } from '../../../grpc/tests/support/raw-server.js';
import { startRelay } from '../../../grpc/tests/support/relay.js';
import { started } from '../../../grpc/tests/support/started.js';
import type { ActivityRecord } from '../../src/index.js';
import { ConnectionManagerError } from '../../src/manager/connection-manager-error.js';
import { OperationError } from '../../src/manager/operation-error.js';
import { SocketOpenError } from '../../src/manager/socket-open-error.js';
import { call, echoing, ID, managed, told, unheld } from '../support/managed-grpc.js';
import { waitFor } from '../support/wait-for.js';

function endOf(records: readonly ActivityRecord[]) {
    return records.find(({ grpc }) => grpc?.frame === 'end')?.grpc?.status;
}

describe('a managed gRPC call', () => {
    it('sends several messages, finishes sending and ends with the code of the server', async () => {
        const server = await echoing();
        const { manager, records } = await managed(server.url);

        await manager.calls.start(call('Chat'));
        await manager.calls.send({ connectionId: ID, callId: 'one', message: '{"text":"a"}' });
        await manager.calls.send({ connectionId: ID, callId: 'one', message: '{"text":"b"}' });
        await waitFor(() => {
            expect(told(records).filter((said) => said === 'message in')).toHaveLength(2);
        });
        await manager.calls.end({ connectionId: ID, callId: 'one' });

        await waitFor(() => {
            expect(endOf(records)).toMatchObject({ code: 0, name: 'OK', source: 'server' });
        });
        expect(told(records).filter((said) => said === 'message out')).toHaveLength(2);
        expect(told(records)[0]).toBe('start');
        expect(told(records)).toContain('half-close');
        expect(records[0]).toMatchObject({
            origin: 'saved',
            grpc: { method: 't.Echo/Chat' },
        });
    });

    it('takes the message of a method that takes one with the start', async () => {
        const server = await echoing();
        const { manager, records } = await managed(server.url);

        await manager.calls.start(call('Unary', 'one', '{"text":"hi"}'));

        await waitFor(() => {
            expect(told(records)).toEqual(['start', 'message out', 'message in', 'end']);
        });
        const answered = records.find(
            ({ direction, grpc }) => direction === 'in' && grpc?.frame === 'message',
        );

        expect(answered?.data).toContain('"text":"hi"');
    });

    it('refuses a message the contract cannot take before anything goes out', async () => {
        const server = await echoing();
        const { manager, records } = await managed(server.url);

        await expect(manager.calls.start(call('Unary', 'one', '{"nope":1}'))).rejects.toThrow(
            MessageError,
        );
        await manager.calls.start(call('Unary', 'two', '{}'));

        await waitFor(() => {
            expect(told(records, 'two')).toContain('end');
        });
        expect(told(records)).toEqual([]);
    });

    it('takes no message once this side finished sending, and says so once', async () => {
        const server = await echoing({ ...ECHOING, Chat: () => undefined });
        const { manager, records } = await managed(server.url);

        await manager.calls.start(call('Chat'));
        await manager.calls.end({ connectionId: ID, callId: 'one' });
        await manager.calls.end({ connectionId: ID, callId: 'one' });

        await expect(
            manager.calls.send({ connectionId: ID, callId: 'one', message: '{}' }),
        ).rejects.toThrow(CallClosedError);
        await waitFor(() => {
            expect(told(records)).toEqual(['start', 'half-close']);
        });
    });

    it('ends a cancelled call as cancelled by this side, and takes nothing more of it', async () => {
        const server = await echoing();
        const { manager, records } = await managed(server.url);

        await manager.calls.start(call('Chat'));
        await manager.calls.cancel({ connectionId: ID, callId: 'one' });

        await waitFor(() => {
            expect(endOf(records)).toMatchObject({ code: 1, source: 'client' });
        });
        await expect(
            manager.calls.cancel({ connectionId: ID, callId: 'one' }),
        ).rejects.toMatchObject({ reason: 'call-ended' });
    });

    it('is told as waiting while the server has no stream free, and as started once out', async () => {
        const server = await echoing(ECHOING, { 'grpc.max_concurrent_streams': 1 });
        const { manager, records } = await managed(server.url);

        await manager.calls.start(call('Chat'));
        await manager.calls.start(call('Chat', 'two'));
        await manager.calls.send({ connectionId: ID, callId: 'two', message: '{}' });

        expect(told(records, 'two')).not.toContain('message out');
        await waitFor(() => {
            expect(told(records, 'two')).toEqual(['waiting']);
        });
        await manager.calls.end({ connectionId: ID, callId: 'one' });

        await waitFor(() => {
            expect(told(records, 'two').slice(0, 3)).toEqual(['waiting', 'start', 'message out']);
        });
    });

    it('is lost when its line is cut, and the line that comes back does not ask it again', async () => {
        let calls = 0;
        const server = await echoing({
            ...ECHOING,
            Chat: () => {
                calls += 1;
            },
        });
        const relay = await started(startRelay(server.port));
        const { manager, records, states } = await managed(relay.url);

        await manager.calls.start(call('Chat'));
        await waitFor(() => {
            expect(calls).toBe(1);
        });
        relay.cut();

        await waitFor(() => {
            expect(states.map(({ state }) => state)).toContain('reconnecting');
            expect(states.at(-1)?.state).toBe('open');
        });
        expect(told(records)).toEqual(['start', 'lost']);
        await expect(
            manager.calls.send({ connectionId: ID, callId: 'one', message: '{}' }),
        ).rejects.toMatchObject({ reason: 'call-ended' });
        await manager.calls.start(call('Unary', 'two', '{}'));
        await waitFor(() => {
            expect(told(records, 'two')).toContain('end');
        });
        expect(calls).toBe(1);
    });

    it('lets a call in flight finish when the server says goodbye', async () => {
        let answer: () => void = () => undefined;
        const server = await started(
            startRawServer((stream) => {
                answer = () => {
                    reply(stream, { body: frameOf(ECHO.encode('t.Msg', '{"text":"bye"}')) });
                };
            }),
        );
        const { manager, records, states } = await managed(server.url);

        await manager.calls.start(call('Unary', 'one', '{}'));
        await waitFor(() => {
            expect(told(records)).toContain('message out');
        });
        server.sessions[0]?.goaway(constants.NGHTTP2_NO_ERROR, 1);
        await waitFor(() => {
            expect(states.find(({ state }) => state === 'reconnecting')).toMatchObject({
                answer: 'The server closed the connection: GOAWAY NO_ERROR',
            });
        });
        answer();

        await waitFor(() => {
            expect(endOf(records)).toMatchObject({ code: 0 });
        });
        expect(told(records)).not.toContain('lost');
    });

    it('is refused on a connection that is not gRPC, or not held', async () => {
        const { manager } = unheld();

        await expect(manager.calls.start(call('Chat'))).rejects.toThrow(ConnectionManagerError);
        void manager
            .open({ connectionId: ID, transport: 'websocket', url: 'ws://127.0.0.1:9' })
            .catch(() => undefined);
        expect(() => manager.calls.channel(ID)).toThrow(OperationError);
    });
});

/** A server that holds every call, and says goodbye with the first one in flight. */
async function saysGoodbye(maxAttempts: number) {
    const answers: (() => void)[] = [];
    const server = await started(
        startRawServer((stream) => {
            answers.push(() => {
                reply(stream, { body: frameOf(ECHO.encode('t.Msg', '{"text":"bye"}')) });
            });
        }),
    );
    const held = await managed(server.url, {}, maxAttempts);

    await held.manager.calls.start(call('Unary', 'one', '{}'));
    await waitFor(() => {
        expect(told(held.records)).toContain('message out');
    });
    server.sessions[0]?.goaway(constants.NGHTTP2_NO_ERROR, 1);

    return { ...held, server, answers };
}

describe('a call that outlived a GOAWAY', () => {
    it('finishes after the connection ran out of tries, and the connection goes then', async () => {
        const { manager, records, states, answers } = await saysGoodbye(0);

        await waitFor(() => {
            expect(states.some(({ attempt }) => attempt === 0)).toBe(true);
        });
        expect(told(records)).not.toContain('lost');
        answers[0]?.();

        await waitFor(() => {
            expect(endOf(records)).toMatchObject({ code: 0, source: 'server' });
        });
        expect(() => manager.calls.channel(ID)).toThrow(ConnectionManagerError);
    });

    it('is not cut when the line dialled after it drops: only what that line carried is', async () => {
        const { manager, records, states, server, answers } = await saysGoodbye(3);

        await waitFor(() => {
            expect(states.filter(({ state }) => state === 'open')).toHaveLength(2);
        });
        await manager.calls.start(call('Chat', 'two'));
        await waitFor(() => {
            expect(answers).toHaveLength(2);
        });
        server.sessions[1]?.destroy();

        await waitFor(() => {
            expect(told(records, 'two')).toContain('lost');
        });
        answers[0]?.();
        await waitFor(() => {
            expect(endOf(records)).toMatchObject({ code: 0 });
        });
        expect(told(records)).not.toContain('lost');
    });

    it('is cancelled by a disconnect of a connection that is only held for it', async () => {
        const { manager, records, states } = await saysGoodbye(0);

        await waitFor(() => {
            expect(states.some(({ attempt }) => attempt === 0)).toBe(true);
        });
        await manager.close({ connectionId: ID });

        expect(endOf(records)).toMatchObject({ code: 1, source: 'client' });
        expect(states.slice(-2).map(({ state }) => state)).toEqual(['closing', 'closed']);
        expect(() => manager.calls.channel(ID)).toThrow(ConnectionManagerError);
    });

    it('lets that connection go when every call of it is cancelled at once', async () => {
        const { manager, records, states } = await saysGoodbye(0);

        await waitFor(() => {
            expect(states.some(({ attempt }) => attempt === 0)).toBe(true);
        });
        await manager.calls.cancelAll(ID);

        expect(endOf(records)).toMatchObject({ code: 1, source: 'client' });
        expect(() => manager.calls.channel(ID)).toThrow(ConnectionManagerError);
    });
});

describe('opening a gRPC connection', () => {
    it('is refused with why when no server takes it', async () => {
        const { manager } = unheld();
        const opening = manager.open({
            connectionId: ID,
            transport: 'grpc',
            url: 'grpc://127.0.0.1:9',
        });

        await expect(opening).rejects.toThrow(SocketOpenError);
        await expect(opening).rejects.toMatchObject({ reason: 'refused' });
    });
});
