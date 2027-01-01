// The tool of `test-connection-tool.ts` over gRPC: each saved message goes to its method
// (`grpc-sends.ts`), the calls that take several are ended after the last, each end is judged by
// what it says (`call-endings.ts`, `pending-answers.ts`) and listening stops as `test-goal.ts` says.
import type {
    handleBidiStreamingCall,
    handleServerStreamingCall,
    handleUnaryCall,
} from '@grpc/grpc-js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Msg } from '../../../../../../packages/grpc/tests/support/echo-contract.js';
import { ECHOING, refusing } from '../../../../../../packages/grpc/tests/support/echo-handlers.js';
import { startEchoServer } from '../../../../../../packages/grpc/tests/support/echo-server.js';
import { startReflectionServer } from '../../../../../../packages/grpc/tests/support/reflection-server.js';
import { type Relay, startRelay } from '../../../../../../packages/grpc/tests/support/relay.js';
import {
    type Frames,
    type GrpcFixture,
    startGrpcFixture,
    told,
} from '../../support/grpc-connection.js';

/** Gives back what it is sent twice and then stays quiet, as a stream of news would. */
const split: handleServerStreamingCall<Msg, Msg> = (call) => {
    call.on('error', () => undefined);
    call.write(call.request);
    call.write(call.request);
};

const silent: handleUnaryCall<Msg, Msg> = () => undefined;

const deaf: handleBidiStreamingCall<Msg, Msg> = (call) => {
    call.on('error', () => undefined);
    call.on('data', () => undefined);
};

let fixture: GrpcFixture;

beforeEach(async () => {
    fixture = await startGrpcFixture();
});

afterEach(async () => {
    await fixture.stop();
});

function calls(frames: Frames): number {
    return new Set(frames.map(({ grpc }) => grpc?.callId)).size;
}

describe('a test of a gRPC connection', () => {
    it('writes the messages of a bidi method on one call and ends it after the last', async () => {
        await fixture.connected();

        const send = [
            await fixture.message('one', 'Chat', 'a'),
            await fixture.message('two', 'Chat', 'b'),
        ];
        const report = await fixture.test({ id: 'chat/service', send });
        const end = report.frames.at(-1);

        expect(report).toMatchObject({ opened: true, ended: 'settled', passed: true });
        expect(calls(report.frames)).toBe(1);
        expect(told(report.frames).filter((each) => each === 'in message')).toHaveLength(2);
        expect(told(report.frames)).toContain('out half-close');
        expect(end?.grpc).toMatchObject({ frame: 'end', status: { name: 'OK' } });
    });

    it('makes a call of each message of a unary method', async () => {
        await fixture.connected();

        const send = [
            await fixture.message('one', 'Unary', 'a'),
            await fixture.message('two', 'Unary', 'b'),
        ];
        const report = await fixture.test({ id: 'chat/service', send });

        expect(report).toMatchObject({ ended: 'settled', passed: true });
        expect(calls(report.frames)).toBe(2);
    });

    it('lets a server stream stay quiet', async () => {
        await fixture.connected({ Split: split });

        const send = [await fixture.message('one', 'Split', 'a')];
        const report = await fixture.test({ id: 'chat/service', send });

        expect(report).toMatchObject({ ended: 'settled', passed: true, failure: null });
    });

    /** The test ends it after judging: what it heard is what passes or fails. */
    it('says how a call still alive ended when the test closes, once', async () => {
        await fixture.connected({ Split: split });

        const send = [await fixture.message('one', 'Split', 'a')];
        const report = await fixture.test({ id: 'chat/service', send });
        const ends = report.frames.filter(({ grpc }) => grpc?.frame === 'end');

        expect(report.passed).toBe(true);
        expect(ends).toHaveLength(1);
        expect(report.frames.at(-1)?.grpc).toMatchObject({
            frame: 'end',
            status: { name: 'CANCELLED', source: 'client' },
        });
    });

    it('counts only the messages of the calls for a waitFor', async () => {
        await fixture.connected({ Split: split });

        const send = [await fixture.message('one', 'Split', 'a')];
        const report = await fixture.test({
            id: 'chat/service',
            send,
            waitFor: { messages: 2 },
        });

        expect(report).toMatchObject({ ended: 'condition', passed: true });
        expect(told(report.frames).filter((each) => each === 'in message')).toHaveLength(2);
    });

    /** The start, the metadata and what was sent are no message of the 100. */
    it('has room for the 100 messages of a stream it waits for', async () => {
        const flood: handleServerStreamingCall<Msg, Msg> = (call) => {
            call.on('error', () => undefined);

            for (let index = 0; index < 150; index += 1) {
                call.write(call.request);
            }

            call.end();
        };

        await fixture.connected({ Split: flood });

        const send = [await fixture.message('one', 'Split', 'a')];
        const report = await fixture.test({
            id: 'chat/service',
            send,
            waitFor: { messages: 100 },
        });

        expect(report).toMatchObject({ ended: 'condition', passed: true });
        expect(told(report.frames).filter((each) => each === 'in message')).toHaveLength(100);
    });

    it('fails a call that must be answered and was not', async () => {
        await fixture.connected({ Unary: silent });

        const send = [await fixture.message('one', 'Unary', 'a')];
        const report = await fixture.test({ id: 'chat/service', send, timeoutMs: 3_000 });

        expect(report).toMatchObject({ ended: 'timeout', passed: false, failure: 'ack' });
    });

    it('fails a status other than OK only when strict', async () => {
        await fixture.connected({ Unary: refusing });

        const send = [await fixture.message('one', 'Unary', 'a')];
        const lenient = await fixture.test({ id: 'chat/service', send });
        const strict = await fixture.test({ id: 'chat/service', send, strict: true });

        expect(lenient).toMatchObject({ passed: true, failure: null });
        expect(lenient.frames.at(-1)?.grpc?.status).toMatchObject({
            name: 'PERMISSION_DENIED',
            source: 'server',
        });
        expect(strict).toMatchObject({ passed: false, failure: 'status' });
    });

    it('never passes a call this side had to end', async () => {
        await fixture.connected({ Chat: deaf }, { deadlineMs: 300 });

        const send = [await fixture.message('one', 'Chat', 'a')];
        const report = await fixture.test({ id: 'chat/service', send });

        expect(report).toMatchObject({ passed: false, failure: 'call' });
        expect(report.frames.at(-1)?.grpc?.status).toMatchObject({
            name: 'DEADLINE_EXCEEDED',
            source: 'client',
        });
    });

    it('gives a call as lost when the line goes, and never passes it', async () => {
        const cutting: handleBidiStreamingCall<Msg, Msg> = (call) => {
            call.on('error', () => undefined);
            call.on('data', () => {
                relay.cut();
            });
        };

        const behind = await startEchoServer({ ...ECHOING, Chat: cutting });

        const relay: Relay = await startRelay(behind.port);

        fixture.serve(behind);
        await fixture.defined(`grpc://127.0.0.1:${String(relay.port)}`);

        const send = [await fixture.message('one', 'Chat', 'a')];
        const report = await fixture.test({ id: 'chat/service', send });

        relay.stop();
        expect(report).toMatchObject({ passed: false, failure: 'call' });
        expect(told(report.frames)).toContain('in lost');
    });

    it('asks the server for its methods when the connection has no definition', async () => {
        const server = await startReflectionServer();

        fixture.serve(server);
        await fixture.connection('asked', { transport: 'grpc', url: server.url });

        const send = [
            await fixture.saved('get', 'grpc', {
                method: 'shop.Shop/Get',
                payload: '{}',
                payloadType: 'json',
                schema: '',
            }),
        ];
        const report = await fixture.test({ id: 'chat/asked', send, strict: true });

        expect(report).toMatchObject({ opened: true, passed: false, failure: 'status' });
        expect(report.frames.at(-1)?.grpc?.status).toMatchObject({ name: 'UNIMPLEMENTED' });
    });
});
