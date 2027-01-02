import { constants, type ServerHttp2Stream } from 'node:http2';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { ECHO } from '../support/echo-contract.js';
import { frameOf, startRawServer } from '../support/raw-server.js';
import { messagesOf, runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

const DEADLINE_MS = 60_000;
const COUNT = 100;

/** A server that resets the stream as soon as it opens, after doing what is given. */
async function cutting(before: () => void = () => undefined): Promise<string> {
    const server = await started(
        startRawServer((stream: ServerHttp2Stream) => {
            before();
            stream.close(constants.NGHTTP2_CANCEL);
        }),
    );

    return server.url;
}

afterEach(() => {
    vi.useRealTimers();
});

describe('a call the server cuts off without a status', () => {
    it('keeps the messages that arrived before the cut, however far behind the reader is', async () => {
        const message = frameOf(ECHO.encode('t.Msg', '{"text":"a"}'));
        const server = await started(
            startRawServer((stream: ServerHttp2Stream) => {
                // Without trailers to wait for, the stream would end before it is reset.
                stream.respond(
                    { ':status': 200, 'content-type': 'application/grpc' },
                    { waitForTrailers: true },
                );
                // More than a paused stream takes in, so some are still with the library.
                stream.write(Buffer.concat(Array.from({ length: COUNT }, () => message)), () => {
                    stream.close(constants.NGHTTP2_CANCEL);
                });
            }),
        );
        const gate = Promise.withResolvers<undefined>();
        const run = runCall('Chat', {
            url: server.url,
            onReport: (report) => (report.kind === 'message' ? gate.promise : undefined),
        });

        run.call.send('{}');
        await run.first('message');
        // A call still open to writing has not had its status yet.
        await vi.waitFor(() => {
            expect(run.call.writable).toBe(false);
        });
        gate.resolve(undefined);

        expect(await run.end).toMatchObject({ code: 1, source: 'client' });
        expect(messagesOf(run.reports)).toHaveLength(COUNT);
    });

    it('is not told as a cancel of the person', async () => {
        const run = runCall('Unary', { url: await cutting(), deadlineMs: DEADLINE_MS });

        run.call.send('{}');

        expect(await run.end).toMatchObject({
            code: 1,
            name: 'CANCELLED',
            message: 'The server cut the call off without giving a status',
            source: 'client',
            cut: true,
        });
    });

    /** Whether it had answered or not: it was reached, and what the call did is unknown. */
    it.each([
        ['before it answers', false],
        ['halfway through its answer', true],
    ])('is not one that never reached it when the connection goes %s', async (_name, answering) => {
        const { url } = await started(
            startRawServer((stream: ServerHttp2Stream) => {
                if (answering) {
                    stream.respond({ ':status': 200, 'content-type': 'application/grpc' });
                    stream.write(frameOf(ECHO.encode('t.Msg', '{"text":"a"}')));
                }

                setImmediate(() => {
                    stream.session?.destroy();
                });
            }),
        );
        const run = runCall('Unary', { url });

        run.call.send('{}');

        const end = await run.end;

        expect(end).toMatchObject({ source: 'client', cut: true });
        expect(end.failure).toBeUndefined();
    });

    it('is a cancel of the person when it is one', async () => {
        const { url } = await started(startRawServer(() => undefined));
        const run = runCall('Unary', { url });

        run.call.send('{}');
        await run.first('sent');
        run.call.cancel();

        const end = await run.end;

        expect(end).toMatchObject({ code: 1, source: 'client' });
        expect(end.cut).toBeUndefined();
    });

    /** `grpc-timeout` is rounded: a server can cut a few milliseconds before the clock here. */
    it.each([
        ['once the deadline passed', 0],
        ['a rounding before the deadline', 10],
    ])('is the deadline when it comes %s', async (_name, early) => {
        vi.useFakeTimers({ toFake: ['Date'] });

        const url = await cutting(() => {
            vi.setSystemTime(Date.now() + DEADLINE_MS - early);
        });
        const run = runCall('Unary', { url, deadlineMs: DEADLINE_MS });

        run.call.send('{}');

        const end = await run.end;

        expect(end).toMatchObject({
            code: 4,
            name: 'DEADLINE_EXCEEDED',
            message: 'The deadline passed and the server cut the call off',
            source: 'client',
        });
        // Out of time, and no line that went: a send reads the two apart.
        expect(end.cut).toBeUndefined();
    });
});

describe('a server that says the deadline passed', () => {
    /** It keeps the deadline this side sent: which clock rings first cannot change the verdict. */
    it.each([
        ['at the deadline of the call, as the time of this side running out', 5, 'client'],
        ['long before it, as an answer of its own', DEADLINE_MS / 2, 'server'],
    ])('is told %s', async (_name, early, source) => {
        vi.useFakeTimers({ toFake: ['Date'] });

        const { url } = await started(
            startRawServer((stream: ServerHttp2Stream) => {
                vi.setSystemTime(Date.now() + DEADLINE_MS - early);
                stream.respond(
                    { ':status': 200, 'content-type': 'application/grpc', 'grpc-status': '4' },
                    { endStream: true },
                );
            }),
        );
        const run = runCall('Unary', { url, deadlineMs: DEADLINE_MS });

        run.call.send('{}');

        expect(await run.end).toMatchObject({ code: 4, name: 'DEADLINE_EXCEEDED', source });
    });
});
