// How long `test_connection` listens over gRPC: a `waitFor` keeps the bidi calls open while it
// listens (`connection-test.ts`, `grpc-sends.ts`), and "timeoutMs" cuts what has not been sent yet
// (`socket-sends.ts`).
import type { ServerHttp2Stream } from 'node:http2';

import type { handleBidiStreamingCall } from '@grpc/grpc-js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Msg } from '../../../../../../packages/grpc/tests/support/echo-contract.js';
import { startRawServer } from '../../../../../../packages/grpc/tests/support/raw-server.js';
import { waitFor } from '../../../../../../packages/transport-async/tests/support/wait-for.js';
import { type GrpcFixture, startGrpcFixture, told } from '../../support/grpc-connection.js';

/** Says three things of its own once asked, and hangs up as soon as the client ends sending. */
const news: handleBidiStreamingCall<Msg, Msg> = (call) => {
    let left = 3;
    let timer: NodeJS.Timeout | undefined;

    call.on('error', () => {
        clearInterval(timer);
    });
    call.once('data', (message: Msg) => {
        // timing-policy: the news that come after what was sent are what is tested
        timer = setInterval(() => {
            call.write(message);
            left -= 1;

            if (left === 0) {
                clearInterval(timer);
            }
        }, 100);
    });
    call.on('end', () => {
        clearInterval(timer);
        call.end();
    });
};

/** Answers only once the client has said all it had to say. */
const afterwards: handleBidiStreamingCall<Msg, Msg> = (call) => {
    const heard: Msg[] = [];

    call.on('error', () => undefined);
    call.on('data', (message: Msg) => {
        heard.push(message);
    });
    call.on('end', () => {
        for (const message of heard) {
            call.write(message);
        }

        call.end();
    });
};

let fixture: GrpcFixture;

beforeEach(async () => {
    fixture = await startGrpcFixture();
});

afterEach(async () => {
    await fixture.stop();
});

async function waited(messages: number) {
    const send = [await fixture.message('one', 'Chat', 'a')];

    return fixture.test({ id: 'chat/service', send, waitFor: { messages } });
}

describe('how long a test of a gRPC connection listens', () => {
    it('keeps a bidi call open while it waits for what the server says on its own', async () => {
        await fixture.connected({ Chat: news });

        const report = await waited(3);

        expect(report).toMatchObject({ ended: 'condition', passed: true });
        expect(told(report.frames).filter((each) => each === 'in message')).toHaveLength(3);
        expect(told(report.frames)).toContain('out half-close');
    });

    it('ends the sending when the server stays quiet, for one that answers after', async () => {
        await fixture.connected({ Chat: afterwards });

        const report = await waited(1);

        expect(report).toMatchObject({ ended: 'condition', passed: true });
    });

    it('cuts at "timeoutMs" a reading of the server that never answers', async () => {
        const streams: ServerHttp2Stream[] = [];
        const server = await startRawServer((stream) => {
            streams.push(stream);
        });

        fixture.serve(server);
        await fixture.connection('service', { transport: 'grpc', url: server.url });

        const send = [await fixture.message('one', 'Unary', 'a')];
        const report = await fixture.test({ id: 'chat/service', send, timeoutMs: 1_500 });

        expect(report).toMatchObject({ opened: true, ended: 'timeout', passed: false });
        expect(report.sent[0]?.error).toContain('ran out of time');
        expect(streams).toHaveLength(1);
        await waitFor(() => {
            expect(streams[0]?.closed).toBe(true);
        });
    });
});
