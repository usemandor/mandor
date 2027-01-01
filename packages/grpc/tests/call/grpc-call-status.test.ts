import { gzipSync } from 'node:zlib';

import { Metadata, status as Status, type handleUnaryCall } from '@grpc/grpc-js';
import { afterEach, describe, expect, it } from 'vitest';

import { contractOf } from '../contract-of.js';
import { ECHO, type Msg } from '../support/echo-contract.js';
import { startEchoServer, type TestServer } from '../support/echo-server.js';
import { frameOf, reply, startRawServer } from '../support/raw-server.js';
import { messagesOf, runCall } from '../support/run-call.js';

/** The shape of `google.rpc.Status`, with the `Any`s written by hand. */
const WIRE = contractOf(`
message Holder { string type_url = 1; bytes value = 2; }
message Status { int32 code = 1; string message = 2; repeated Holder details = 3; }
message Info { string reason = 1; }
`);

const servers: TestServer[] = [];

afterEach(() => {
    servers.splice(0).forEach((server) => {
        server.stop();
    });
});

async function started(server: Promise<TestServer>): Promise<TestServer> {
    const ready = await server;

    servers.push(ready);

    return ready;
}

function echoBytes(msg: object): Uint8Array {
    return ECHO.encode('t.Msg', JSON.stringify(msg));
}

function detail(typeUrl: string, value: Uint8Array) {
    return { typeUrl, value: Buffer.from(value).toString('base64') };
}

function statusBytes(details: object[]): Buffer {
    const json = { code: 3, message: 'bad', details };

    return Buffer.from(WIRE.encode('t.Status', JSON.stringify(json)));
}

describe('how a call ends', () => {
    it('opens the details of an error with the standard types and those of the contract', async () => {
        const info = WIRE.encode('t.Info', '{"reason": "quota"}');
        const bytes = statusBytes([
            detail('type.googleapis.com/google.rpc.ErrorInfo', info),
            detail('type.googleapis.com/t.Msg', echoBytes({ text: 'mine' })),
            detail('type.googleapis.com/t.Nope', new Uint8Array([1])),
            detail('type.googleapis.com/t.Msg', new Uint8Array([0x0a, 0x7f])),
        ]);
        const fail: handleUnaryCall<Msg, Msg> = (_call, done) => {
            const metadata = new Metadata();

            metadata.add('grpc-status-details-bin', bytes);
            done({ code: Status.INVALID_ARGUMENT, details: 'bad input', metadata });
        };

        const server = await started(startEchoServer({ Unary: fail }));
        const run = runCall('Unary', { url: server.url });

        run.call.send('{}');

        const end = await run.end;

        expect(end).toMatchObject({
            code: 3,
            name: 'INVALID_ARGUMENT',
            message: 'bad input',
            source: 'server',
        });
        expect(end.details).toEqual([
            expect.objectContaining({ reason: 'quota' }),
            expect.objectContaining({ text: 'mine' }),
            { '@type': 'type.googleapis.com/t.Nope', value: 'AQ==' },
            { '@type': 'type.googleapis.com/t.Msg', value: 'Cn8=' },
        ]);
    });

    it('gives no details for bytes that are no status', async () => {
        const server = await started(
            startRawServer((stream) => {
                reply(stream, {
                    trailers: { 'grpc-status': '3', 'grpc-status-details-bin': '/////w' },
                });
            }),
        );
        const run = runCall('Unary', { url: server.url });

        run.call.send('{}');

        expect(await run.end).toMatchObject({ code: 3, details: [], source: 'server' });
    });

    it('keeps every message the server sent before an error status', async () => {
        const frames = [1, 2, 3, 4, 5].map((times) => frameOf(echoBytes({ times })));
        const server = await started(
            startRawServer((stream) => {
                reply(stream, {
                    body: Buffer.concat(frames),
                    trailers: { 'grpc-status': '13', 'grpc-message': 'boom%20now' },
                });
            }),
        );
        const run = runCall('Split', { url: server.url });

        run.call.send('{}');

        expect(await run.end).toMatchObject({ code: 13, message: 'boom now', source: 'server' });
        expect(messagesOf(run.reports)).toEqual([1, 2, 3, 4, 5].map((times) => ({ times })));
    });

    it('opens the compressed ones of those too, and says which it cannot read', async () => {
        const packed = gzipSync(echoBytes({ text: 'zip' }));
        const server = await started(
            startRawServer((stream) => {
                reply(stream, {
                    head: { 'grpc-encoding': 'gzip' },
                    body: Buffer.concat([
                        frameOf(packed, true),
                        frameOf(packed, true),
                        frameOf(Buffer.from('not gzip'), true),
                    ]),
                    trailers: { 'grpc-status': '8' },
                });
            }),
        );
        const run = runCall('Split', { url: server.url });

        run.call.send('{}');
        await run.end;

        expect(messagesOf(run.reports)).toEqual([{ text: 'zip' }, { text: 'zip' }]);
        expect(run.reports.filter((report) => report.kind === 'unreadable')).toEqual([
            expect.objectContaining({ size: 8 }),
        ]);
    });

    it('reports a message the contract cannot read with its bytes', async () => {
        const server = await started(
            startRawServer((stream) => {
                reply(stream, { body: frameOf(new Uint8Array([0x0a, 0x7f])) });
            }),
        );
        const run = runCall('Unary', { url: server.url });

        run.call.send('{}');

        expect((await run.end).code).toBe(0);
        expect(await run.first('unreadable')).toMatchObject({ size: 2, base64: 'Cn8=' });
    });

    it('takes a response that is only trailers', async () => {
        const server = await started(
            startRawServer((stream) => {
                stream.respond(
                    {
                        ':status': 200,
                        'content-type': 'application/grpc',
                        'grpc-status': '12',
                        'x-why': 'gone',
                    },
                    { endStream: true },
                );
            }),
        );
        const run = runCall('Unary', { url: server.url });

        run.call.send('{}');

        const end = await run.end;

        expect(end).toMatchObject({ code: 12, name: 'UNIMPLEMENTED', source: 'server' });
        expect(end.trailers).toContainEqual({ key: 'x-why', value: 'gone' });
        expect(run.reports.some((report) => report.kind === 'metadata')).toBe(false);
    });

    it('says what answered when it was not gRPC, and that the status is its own', async () => {
        const server = await started(
            startRawServer((stream) => {
                stream.respond({ ':status': 502, 'content-type': 'text/html' });
                stream.end('<html>bad gateway</html>');
            }),
        );
        const run = runCall('Unary', { url: server.url });

        run.call.send('{}');

        expect(await run.end).toMatchObject({
            code: 14,
            source: 'client',
            http: { status: 502, contentType: 'text/html' },
        });
    });

    it('says nothing answered in place of gRPC when gRPC did', async () => {
        const server = await started(
            startRawServer((stream) => {
                stream.respond({ ':status': 200, 'content-type': 'application/grpc' });
            }),
        );
        const run = runCall('Chat', { url: server.url, deadlineMs: 200 });

        await run.first('metadata');

        const end = await run.end;

        expect(end).toMatchObject({ code: 4, source: 'client' });
        expect(end.http).toBeUndefined();
    });

    it('does not pass off as the server own a stream that ends without trailers', async () => {
        const server = await started(
            startRawServer((stream) => {
                stream.respond({ ':status': 200, 'content-type': 'application/grpc' });
                stream.end(frameOf(echoBytes({ text: 'half' })));
            }),
        );
        const run = runCall('Split', { url: server.url });

        run.call.send('{}');

        const end = await run.end;

        expect(end.source).toBe('client');
        expect(end.code).not.toBe(0);
        expect(end.failure).toBeUndefined();
    });

    it('does not pass off as the server own a stream it reset', async () => {
        const server = await started(
            startRawServer((stream) => {
                stream.respond({ ':status': 200, 'content-type': 'application/grpc' });
                stream.write(frameOf(echoBytes({ text: 'cut' })), () => {
                    setImmediate(() => {
                        stream.close(2);
                    });
                });
            }),
        );
        const run = runCall('Split', { url: server.url });

        run.call.send('{}');

        expect((await run.end).source).toBe('client');
    });

    it('stops a message over the limit of the request, as its own decision', async () => {
        const server = await started(
            startRawServer((stream) => {
                reply(stream, { body: frameOf(echoBytes({ text: 'x'.repeat(2000) })) });
            }),
        );
        const run = runCall('Unary', { url: server.url, maxReceiveBytes: 1000 });

        run.call.send('{}');

        const end = await run.end;

        expect(end).toMatchObject({ code: 8, name: 'RESOURCE_EXHAUSTED', source: 'client' });
        expect(messagesOf(run.reports)).toEqual([]);
    });

    it('takes a message over the four megabytes the library would stop at', async () => {
        const text = 'x'.repeat(5 * 1024 * 1024);
        const server = await started(
            startRawServer((stream) => {
                reply(stream, { body: frameOf(echoBytes({ text })) });
            }),
        );
        const run = runCall('Unary', { url: server.url });

        run.call.send('{}');

        expect((await run.end).code).toBe(0);
        expect(messagesOf(run.reports)).toEqual([{ text }]);
    });
});

describe('what is sent once', () => {
    it('is not tried again on a stream the server refused', async () => {
        let streams = 0;
        const server = await started(
            startRawServer((stream) => {
                streams += 1;
                stream.close(7);
            }),
        );
        const run = runCall('Unary', { url: server.url });

        run.call.send('{}');

        expect(await run.end).toMatchObject({ source: 'client' });
        expect(streams).toBe(1);
    });
});
