import { describe, expect, it, vi } from 'vitest';

import { GrpcUrlError } from '../../src/network/grpc-url-error.js';
import { MetadataError } from '../../src/metadata/metadata-error.js';
import { WireRecord } from '../../src/wire/wire-record.js';
import { startRawServer, startSilentServer } from '../support/raw-server.js';
import { runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

function silent() {
    return started(startRawServer(() => undefined));
}

describe('a call that never reaches a status of the server', () => {
    it('says the port refused the connection', async () => {
        const run = runCall('Unary', { url: 'grpc://127.0.0.1:1' });

        run.call.send('{}');

        expect(await run.end).toMatchObject({ code: 14, source: 'client', failure: 'refused' });
        expect(run.reports.map((report) => report.kind)).toEqual(['unsent', 'end']);
    });

    it('says the name does not resolve', async () => {
        const run = runCall('Unary', { url: 'grpc://nowhere.invalid:1' });

        expect(await run.end).toMatchObject({ source: 'client', failure: 'unresolved' });
    });

    it('gives the connection its own time and reason, apart from the deadline', async () => {
        const server = await started(startSilentServer());
        const run = runCall('Unary', {
            url: server.url,
            connectTimeoutMs: 200,
            deadlineMs: 60_000,
        });

        run.call.send('{}');

        expect(await run.end).toMatchObject({
            code: 14,
            name: 'UNAVAILABLE',
            message: 'No connection within 200 ms',
            source: 'client',
            failure: 'connect-timeout',
        });
        expect(run.reports.map((report) => report.kind)).toEqual(['unsent', 'end']);
    });

    it('ends at the deadline once connected, as its own decision', async () => {
        const server = await silent();
        const run = runCall('Unary', { url: server.url, deadlineMs: 200 });

        run.call.send('{}');

        const end = await run.end;

        expect(end).toMatchObject({ code: 4, name: 'DEADLINE_EXCEEDED', source: 'client' });
        expect(end.failure).toBeUndefined();
    });

    it('can wait without connect timeout for as long as the deadline says', async () => {
        const server = await started(startSilentServer());
        const run = runCall('Unary', { url: server.url, connectTimeoutMs: 0, deadlineMs: 200 });

        expect(await run.end).toMatchObject({ code: 4, source: 'client' });
    });

    it('is cancelled by the person', async () => {
        const server = await silent();
        const run = runCall('Unary', { url: server.url });

        run.call.send('{}');
        await run.first('sent');
        run.call.cancel();

        const end = await run.end;

        run.call.cancel();

        expect(end).toMatchObject({ code: 1, name: 'CANCELLED', source: 'client' });
        expect(end.failure).toBeUndefined();
    });

    it('says a message did not leave when it is cancelled before connecting', async () => {
        const server = await started(startSilentServer());
        const run = runCall('Chat', { url: server.url });

        run.call.send('{}');
        run.call.send('{}');
        run.call.cancel();
        await run.end;

        expect(run.reports.filter((report) => report.kind === 'unsent')).toEqual([
            { kind: 'unsent', index: 0 },
            { kind: 'unsent', index: 1 },
        ]);
    });

    /** The library confirms a write even when the stream it went to was already down. */
    it('says a message did not leave when its write is confirmed on a stream that is down', async () => {
        const server = await silent();
        const down = vi.spyOn(WireRecord.prototype, 'isWritable').mockReturnValue(false);
        const run = runCall('Chat', { url: server.url });

        run.call.send('{}');

        await expect(run.first('unsent')).resolves.toMatchObject({ index: 0 });
        down.mockRestore();
        run.call.cancel();
        await run.end;
    });

    it('refuses what cannot be used before touching the network', () => {
        expect(() => runCall('Unary', { url: 'localhost:1' })).toThrow(GrpcUrlError);
        expect(() =>
            runCall('Unary', {
                url: 'grpc://127.0.0.1:1',
                metadata: [{ key: 'te', value: 'x' }],
            }),
        ).toThrow(MetadataError);
        expect(() =>
            runCall('Unary', { url: 'grpcs://127.0.0.1:1', tls: { cert: 'none', key: 'none' } }),
        ).toThrow();
    });
});
