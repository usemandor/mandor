import { randomUUID } from 'node:crypto';

import { CHANNELS, type ActivityRecord } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startReflectionServer } from '../../../../../../packages/grpc/tests/support/reflection-server.js';
import { startGrpcSockets, type GrpcSockets } from './support/grpc-sockets.js';

const OK = { ok: true, value: {} };

let sockets: GrpcSockets;

beforeEach(async () => {
    sockets = await startGrpcSockets();
});

afterEach(async () => {
    await sockets.close();
    await sockets.stop();
});

function framesOf(frame: string, direction: 'in' | 'out' = 'in'): ActivityRecord[] {
    return sockets
        .frames()
        .filter((record) => record.grpc?.frame === frame && record.direction === direction);
}

async function ended(): Promise<void> {
    await vi.waitFor(() => {
        expect(framesOf('end')).toHaveLength(1);
    });
}

function texts(direction: 'in' | 'out'): unknown[] {
    return framesOf('message', direction).map(
        (record) => (JSON.parse(record.data) as { text: string }).text,
    );
}

/** Answers every question for a file with this refusal, and the list as it would. */
function refusing(errorResponse: object) {
    return ({ fileContainingSymbol }: { fileContainingSymbol?: string }) =>
        fileContainingSymbol === undefined ? undefined : { errorResponse };
}

function refusal(code: string) {
    return { ok: false, error: { code } };
}

describe('the contract of a gRPC connection', () => {
    it('is read from a definition of the workspace with no channel open', async () => {
        await expect(sockets.contract(sockets.definition)).resolves.toMatchObject({
            ok: true,
            value: { services: [{ name: 't.Echo' }] },
        });
    });

    it('is not asked of a server while the connection is not open', async () => {
        await expect(sockets.contract()).resolves.toMatchObject(refusal('request-unreachable'));
    });

    it('is what the server describes over the open channel', async () => {
        const server = await startReflectionServer();

        try {
            await sockets.openAndWait(server.url);
            await expect(sockets.contract()).resolves.toMatchObject({
                ok: true,
                value: { services: [{ name: 'shop.Shop' }] },
            });
        } finally {
            server.stop();
        }
    });

    it('says why the server would not describe a service, read or called', async () => {
        const errorResponse = { errorCode: 7, errorMessage: 'permission denied' };
        const server = await startReflectionServer({ answer: refusing(errorResponse) });

        try {
            await sockets.openAndWait(server.url);
            await expect(sockets.contract()).resolves.toMatchObject({
                ok: true,
                value: { missing: ['shop.Shop (permission denied)'] },
            });
            await expect(
                sockets.startAsServed(randomUUID(), 'shop.Shop/Get'),
            ).resolves.toMatchObject({
                error: { code: 'grpc-reflection', answer: 'permission denied' },
            });
        } finally {
            server.stop();
        }
    });

    it('says which definition is not there', async () => {
        await expect(sockets.contract('gone')).resolves.toMatchObject(
            refusal('grpc-definition-missing'),
        );
    });
});

describe('the calls of an open gRPC connection', () => {
    it('sends each message with its values resolved, and ends with the status', async () => {
        const call = randomUUID();

        await sockets.openAndWait();
        await expect(sockets.start(call, '{"text":"{{token}}"}')).resolves.toEqual(OK);
        await expect(sockets.send(call, '{"text":"two"}')).resolves.toEqual(OK);
        await expect(sockets.end(call)).resolves.toEqual(OK);
        await ended();

        // The server echoed what it got: the secret left resolved, and the window never shows it.
        expect(texts('in')).toEqual(['[redacted]', 'two']);
        expect(framesOf('end')[0]?.grpc?.status?.code).toBe(0);
    });

    it('keeps the order asked, before the call has even started', async () => {
        const call = randomUUID();

        await sockets.openAndWait();

        const asked = [
            sockets.start(call),
            sockets.send(call, '{"text":"one"}'),
            sockets.send(call, '{"text":"two"}'),
            sockets.send(call, '{"text":"three"}'),
            sockets.end(call),
        ];

        await expect(Promise.all(asked)).resolves.toEqual([OK, OK, OK, OK, OK]);
        await ended();
        expect(texts('out')).toEqual(['one', 'two', 'three']);
    });

    it('never starts a call cancelled while it was being prepared', async () => {
        const dropped = randomUUID();
        const next = randomUUID();

        await sockets.openAndWait();

        const starting = sockets.start(dropped);

        // No end of it will come: the answer itself says it is over.
        await expect(sockets.cancel(dropped)).resolves.toMatchObject(refusal('grpc-call-ended'));
        await expect(starting).resolves.toMatchObject({ error: { code: 'grpc-call-ended' } });
        await sockets.start(next, '{"text":"a"}', 't.Echo/Unary');
        await ended();
        expect(framesOf('start', 'out').map((record) => record.grpc?.callId)).toEqual([next]);
    });

    it('cancels a call that was running', async () => {
        const call = randomUUID();

        await sockets.openAndWait();
        await sockets.start(call);
        await expect(sockets.cancel(call)).resolves.toEqual(OK);
        await ended();
        expect(framesOf('end')[0]?.grpc?.status?.name).toBe('CANCELLED');
    });

    it('says why a message the method does not take was not sent', async () => {
        const call = randomUUID();

        await sockets.openAndWait();
        await sockets.start(call);

        await expect(sockets.send(call, '{"nope":1}')).resolves.toMatchObject(
            refusal('grpc-message'),
        );
        await expect(sockets.send(call, '{"nope":1}')).resolves.toMatchObject({
            error: { answer: expect.stringContaining('nope') as unknown },
        });
    });

    it('says a method the contract does not have', async () => {
        await sockets.openAndWait();

        await expect(sockets.start(randomUUID(), '{}', 't.Echo/Nope')).resolves.toMatchObject(
            refusal('grpc-method'),
        );
    });

    it('takes nothing more for a call that ended', async () => {
        const call = randomUUID();

        await sockets.openAndWait();
        await sockets.start(call, '{}', 't.Echo/Unary');
        await ended();

        await expect(sockets.send(call, '{}')).resolves.toMatchObject(refusal('grpc-call-ended'));
        await expect(sockets.end(call)).resolves.toMatchObject(refusal('grpc-call-ended'));
    });

    it('has no call to start, write, finish or cancel with no open socket', async () => {
        const call = randomUUID();

        await expect(sockets.start(call)).resolves.toMatchObject(refusal('ws-send-failed'));
        await expect(sockets.send(call, '{}')).resolves.toMatchObject(refusal('ws-send-failed'));
        await expect(sockets.end(call)).resolves.toMatchObject(refusal('grpc-call-ended'));
        await expect(sockets.cancel(call)).resolves.toMatchObject(refusal('grpc-call-ended'));
    });

    it('refuses what is off the contract of each channel', async () => {
        const channels = [
            CHANNELS.wsGrpcContract,
            CHANNELS.wsCallStart,
            CHANNELS.wsCallSend,
            CHANNELS.wsCallEnd,
            CHANNELS.wsCallCancel,
        ];

        for (const channel of channels) {
            await expect(sockets.ipc.call(channel, {})).resolves.toMatchObject(
                refusal('bad-request'),
            );
        }
    });
});
