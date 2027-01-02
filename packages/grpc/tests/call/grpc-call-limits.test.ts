import { describe, expect, it } from 'vitest';

import { CallClosedError } from '../../src/call/call-closed-error.js';
import { MetadataError } from '../../src/metadata/metadata-error.js';
import { reply, startRawServer, startSilentServer } from '../support/raw-server.js';
import { runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

describe('the numbers and words a person can set', () => {
    it('waits to connect as long as the longest timer can, not one millisecond', async () => {
        const server = await started(startSilentServer());
        const run = runCall('Unary', {
            url: server.url,
            connectTimeoutMs: 2 ** 40,
            deadlineMs: 200,
        });

        expect(await run.end).toMatchObject({ code: 4, source: 'client' });
    });

    it('has no deadline when it is set to zero', async () => {
        const server = await started(
            startRawServer((stream) => {
                reply(stream, {});
            }),
        );
        const run = runCall('Split', { url: server.url, deadlineMs: 0 });

        run.call.send('{}');

        expect(await run.end).toMatchObject({ code: 0 });
    });

    it('refuses a user agent that cannot travel', () => {
        const metadata = [{ key: 'user-agent', value: 'a\nb' }];

        expect(() => runCall('Unary', { url: 'grpc://127.0.0.1:1', metadata })).toThrow(
            MetadataError,
        );
    });

    it('takes no more messages once cancelled', async () => {
        const server = await started(startSilentServer());
        const run = runCall('Chat', { url: server.url });

        run.call.cancel();

        expect(run.call.writable).toBe(false);
        expect(() => run.call.send('{}')).toThrow(CallClosedError);
        await run.end;
    });
});
