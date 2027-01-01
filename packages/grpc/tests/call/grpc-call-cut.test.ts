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
        });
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

        expect(await run.end).toMatchObject({
            code: 4,
            name: 'DEADLINE_EXCEEDED',
            message: 'The deadline passed and the server cut the call off',
            source: 'client',
        });
    });
});
