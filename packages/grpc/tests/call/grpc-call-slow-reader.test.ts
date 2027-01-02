import { describe, expect, it } from 'vitest';

import { ECHO } from '../support/echo-contract.js';
import { frameOf, reply, startRawServer } from '../support/raw-server.js';
import { messagesOf, type Run, runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

const COUNT = 100;
const MESSAGE = frameOf(
    ECHO.encode('Msg', JSON.stringify({ blob: Buffer.alloc(64 * 1024).toString('base64') })),
);

/** Far more than the windows hold, so the status waits behind what the reader has not taken. */
async function flood(): Promise<string> {
    const body = Buffer.concat(Array.from({ length: COUNT }, () => MESSAGE));
    const server = await started(
        startRawServer((stream) => {
            reply(stream, { body, trailers: { 'grpc-status': '9', 'grpc-message': 'enough' } });
        }),
    );

    return server.url;
}

/** A call whose reader stays on the first message until it is let go. */
async function held(deadlineMs?: number): Promise<{ run: Run; release: () => void }> {
    const gate = Promise.withResolvers<undefined>();
    const run = runCall('Split', {
        url: await flood(),
        deadlineMs,
        onReport: (report) => (report.kind === 'message' ? gate.promise : undefined),
    });

    run.call.send('{}');
    await run.first('message');

    return {
        run,
        release: () => {
            gate.resolve(undefined);
        },
    };
}

describe('a call whose reader is behind when it ends', () => {
    it('gives every message the server sent before its error status', async () => {
        const { run, release } = await held();

        release();

        expect(await run.end).toMatchObject({ code: 9, message: 'enough', source: 'server' });
        expect(messagesOf(run.reports)).toHaveLength(COUNT);
    });

    it('still reports its end when cancelled', async () => {
        const { run, release } = await held();

        run.call.cancel();
        release();

        expect(await run.end).toMatchObject({ code: 1, source: 'client' });
    });

    it('still reports its end when its deadline passes meanwhile', async () => {
        const { run, release } = await held(300);

        await new Promise((resolve) => {
            // timing-policy: the deadline has to pass while the reader is still held.
            setTimeout(resolve, 600);
        });
        release();

        expect(await run.end).toMatchObject({ code: 4, source: 'client' });
    });
});
