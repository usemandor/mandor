import { randomUUID } from 'node:crypto';

import { OperationError } from '@mandor/transport-async';
import { describe, expect, it } from 'vitest';

import { ECHO, echoMethod } from '../../../../../../packages/grpc/tests/support/echo-contract.js';
import {
    cancelCallOverSocket,
    endCallOverSocket,
    sendOnCallOverSocket,
    startCallOverSocket,
} from '../../../../src/main/ws/call-sockets.js';

import { callDeps, repo, socketOf, useCallRepo } from './support/call-deps.js';

const OK = { ok: true, value: {} };

function named() {
    return { connectionId: 'service', callId: randomUUID() };
}

function written(call: { connectionId: string; callId: string }, message: string) {
    return { ...call, workspaceId: 'payments', origin: null, itemPath: null, message };
}

function asked(call = named(), how: Record<string, unknown> = {}) {
    const place = { workspaceId: 'payments', origin: null, itemPath: null };

    return { ...call, ...place, method: 't.Echo/Chat', definition: 'echo', ...how };
}

function refused(code: string) {
    return { ok: false, error: { code } };
}

useCallRepo();

describe('starting a call', () => {
    it('hands the port the method of a definition, with no channel asked for', async () => {
        const { deps, calls, contracts } = callDeps();
        const call = named();

        await expect(startCallOverSocket(deps, asked(call))).resolves.toEqual(OK);

        expect(calls.channel).not.toHaveBeenCalled();
        expect(contracts.of).toHaveBeenCalledWith(
            { root: repo.root, workspaceId: 'payments', definition: 'echo' },
            undefined,
        );
        expect(calls.start).toHaveBeenCalledWith({
            ...call,
            contract: ECHO,
            method: echoMethod('Chat'),
            message: undefined,
            origin: undefined,
        });
        expect(deps.turns.starting.size).toBe(0);
    });

    it('asks the server over the channel when no definition says the method', async () => {
        const { deps, calls, contracts } = callDeps();

        await expect(
            startCallOverSocket(deps, asked(named(), { definition: undefined })),
        ).resolves.toMatchObject(refused('bad-request'));

        expect(calls.channel).toHaveBeenCalledWith('service');
        expect(contracts.of).not.toHaveBeenCalled();
    });

    it('resolves the first message against the environment the socket opened with', async () => {
        const { deps, calls } = callDeps();
        const how = { message: '{"text":"{{who}}"}', origin: 'Greet' };

        await startCallOverSocket(deps, asked(named(), how));

        expect(calls.start).toHaveBeenCalledWith(
            expect.objectContaining({ message: '{"text":"world"}', origin: 'Greet' }),
        );
    });

    it('starts nothing for a method the contract does not have', async () => {
        const { deps, calls } = callDeps();

        await expect(
            startCallOverSocket(deps, asked(named(), { method: 't.Echo/Nope' })),
        ).resolves.toMatchObject(refused('grpc-method'));
        expect(calls.start).not.toHaveBeenCalled();
    });

    it('never starts a call cancelled while it was being prepared', async () => {
        const { deps, calls } = callDeps();
        const call = named();
        const starting = startCallOverSocket(deps, asked(call));

        await expect(cancelCallOverSocket(deps, call)).resolves.toMatchObject(
            refused('grpc-call-ended'),
        );
        await expect(starting).resolves.toMatchObject(refused('grpc-call-ended'));
        expect(calls.start).not.toHaveBeenCalled();
        expect(calls.cancel).not.toHaveBeenCalled();
    });

    it('never falls into the socket that took the place of the one it was resolved for', async () => {
        const { deps, calls } = callDeps();
        const starting = startCallOverSocket(deps, asked());

        deps.opened.set('service', socketOf());

        await expect(starting).resolves.toMatchObject(refused('ws-send-failed'));
        expect(calls.start).not.toHaveBeenCalled();
    });
});

describe('what is asked of a live call', () => {
    it('reaches the port in the order it was asked, templates resolved', async () => {
        const { deps, calls } = callDeps();
        const call = named();

        const answers = await Promise.all([
            startCallOverSocket(deps, asked(call)),
            sendOnCallOverSocket(deps, written(call, '{"text":"{{who}}"}')),
            sendOnCallOverSocket(deps, written(call, '{"text":"2"}')),
            endCallOverSocket(deps, call),
        ]);

        expect(answers).toEqual([OK, OK, OK, OK]);
        expect(calls.send.mock.calls.map(([sent]) => sent.message)).toEqual([
            '{"text":"world"}',
            '{"text":"2"}',
        ]);
        expect(calls.start.mock.invocationCallOrder[0]).toBeLessThan(
            calls.send.mock.invocationCallOrder[0] ?? 0,
        );
        expect(calls.send.mock.invocationCallOrder[1]).toBeLessThan(
            calls.end.mock.invocationCallOrder[0] ?? 0,
        );
    });

    it('is over when its socket is gone, and the port is not asked', async () => {
        const { deps, calls } = callDeps();
        const call = named();

        deps.opened.clear();

        await expect(startCallOverSocket(deps, asked(call))).resolves.toMatchObject(
            refused('ws-send-failed'),
        );
        await expect(sendOnCallOverSocket(deps, written(call, '{}'))).resolves.toMatchObject(
            refused('ws-send-failed'),
        );
        await expect(endCallOverSocket(deps, call)).resolves.toMatchObject(
            refused('grpc-call-ended'),
        );
        await expect(cancelCallOverSocket(deps, call)).resolves.toMatchObject(
            refused('grpc-call-ended'),
        );
        expect(calls.send).not.toHaveBeenCalled();
        expect(calls.end).not.toHaveBeenCalled();
        expect(calls.cancel).not.toHaveBeenCalled();
    });

    it('is cancelled at once, and says when it had already ended', async () => {
        const { deps, calls } = callDeps();
        const call = named();

        await expect(cancelCallOverSocket(deps, call)).resolves.toEqual(OK);
        calls.cancel.mockRejectedValue(new OperationError('call-ended'));

        await expect(cancelCallOverSocket(deps, call)).resolves.toMatchObject(
            refused('grpc-call-ended'),
        );
        expect(calls.cancel).toHaveBeenCalledWith(call);
    });

    it('refuses what is not the contract of its channel', async () => {
        const { deps } = callDeps();
        const wrong = { connectionId: 'service', callId: 'not-a-uuid' };

        for (const ask of [
            startCallOverSocket,
            sendOnCallOverSocket,
            endCallOverSocket,
            cancelCallOverSocket,
        ]) {
            await expect(ask(deps, wrong)).resolves.toMatchObject(refused('bad-request'));
        }
    });
});
