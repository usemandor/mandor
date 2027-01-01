import { afterEach, describe, expect, it, vi } from 'vitest';

import { GrpcCall } from '../../src/call/grpc-call.js';
import { loadReflectionContract } from '../../src/reflection/load-reflection-contract.js';
import { ReflectionStream } from '../../src/reflection/reflection-stream.js';
import { frameOf, reply, startRawServer, startSilentServer } from '../support/raw-server.js';
import { answerBytes, startReflectionServer } from '../support/reflection-server.js';
import { started } from '../support/started.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('a reading that never gets an answer', () => {
    it('says the server could not be reached', async () => {
        await expect(loadReflectionContract({ url: 'grpc://127.0.0.1:1' })).rejects.toMatchObject({
            kind: 'unreachable',
            end: { failure: 'refused' },
        });
    });

    it('is cancelled mid-connect, closing the connection', async () => {
        const server = await started(startSilentServer());
        const stop = new AbortController();
        const loading = loadReflectionContract({ url: server.url, signal: stop.signal });
        const failed = expect(loading).rejects.toMatchObject({ kind: 'cancelled' });

        await vi.waitFor(() => {
            expect(server.closed()).toEqual([false]);
        });
        stop.abort();
        await failed;
        await vi.waitFor(() => {
            expect(server.closed()).toEqual([true]);
        });
    });

    it('does not dial when cancelled before starting', async () => {
        const server = await started(startSilentServer());
        const signal = AbortSignal.abort();

        await expect(loadReflectionContract({ url: server.url, signal })).rejects.toMatchObject({
            kind: 'cancelled',
        });
        expect(server.closed()).toEqual([]);
    });

    it('stops at the deadline of the request', async () => {
        const server = await started(startRawServer(() => undefined));

        await expect(
            loadReflectionContract({ url: server.url, deadlineMs: 50 }),
        ).rejects.toMatchObject({ kind: 'failed', end: { code: 4, source: 'client' } });
    });

    it('says a server that closes without answering did not answer', async () => {
        const server = await started(
            startRawServer((stream) => {
                reply(stream, {});
            }),
        );

        await expect(loadReflectionContract({ url: server.url })).rejects.toMatchObject({
            kind: 'failed',
            message: 'the server closed without answering',
        });
    });

    it('says what answered when it was not gRPC', async () => {
        const server = await started(
            startRawServer((stream) => {
                stream.respond({ ':status': 404, 'content-type': 'text/html' });
                stream.end('<html></html>');
            }),
        );

        await expect(loadReflectionContract({ url: server.url })).rejects.toMatchObject({
            kind: 'failed',
            end: { source: 'client', http: { status: 404 } },
        });
    });

    it('answers under the path of the URL', async () => {
        const paths: unknown[] = [];
        const server = await started(
            startRawServer((stream, headers) => {
                paths.push(headers[':path']);
                reply(stream, {});
            }),
        );

        await expect(loadReflectionContract({ url: `${server.url}/api` })).rejects.toMatchObject({
            kind: 'failed',
        });
        expect(paths).toEqual(['/api/grpc.reflection.v1.ServerReflection/ServerReflectionInfo']);
    });

    it('says why a server that answers once and closes stopped', async () => {
        const list = answerBytes({ listServicesResponse: { service: [{ name: 'a.B' }] } });
        const server = await started(
            startRawServer((stream) => {
                reply(stream, {
                    body: frameOf(list),
                    trailers: { 'grpc-status': '16', 'grpc-message': 'enough' },
                });
            }),
        );

        await expect(loadReflectionContract({ url: server.url })).rejects.toMatchObject({
            name: 'ReflectionError',
            message: 'enough',
        });
    });

    /** The status can be in before its report is: the question then finds the call closed. */
    it('gives the reason of the server to a question the call no longer takes', async () => {
        const server = await started(
            startRawServer((stream) => {
                reply(stream, { trailers: { 'grpc-status': '16', 'grpc-message': 'enough' } });
            }),
        );

        vi.spyOn(GrpcCall.prototype, 'writable', 'get').mockReturnValue(false);
        await expect(loadReflectionContract({ url: server.url })).rejects.toMatchObject({
            name: 'ReflectionError',
            message: 'enough',
        });
    });

    it('keeps the reason for a question asked after the call ended', async () => {
        const server = await started(
            startRawServer((stream) => {
                reply(stream, { trailers: { 'grpc-status': '16', 'grpc-message': 'enough' } });
            }),
        );
        const stream = new ReflectionStream({ url: server.url }, 'v1');

        try {
            await expect(stream.ask({ listServices: '*' })).rejects.toThrow('enough');
            await expect(stream.ask({ listServices: '*' })).rejects.toThrow('enough');
        } finally {
            stream.dispose();
        }
    });

    it('reads a server with no services', async () => {
        const server = await started(startReflectionServer({ services: [] }));
        const loaded = await loadReflectionContract({ url: server.url });

        expect(loaded.contract.services).toEqual([]);
    });

    it('fails on an answer it cannot read', async () => {
        const server = await started(
            startRawServer((stream) => {
                reply(stream, { body: frameOf(Buffer.from([0xff, 0xff])) });
            }),
        );

        await expect(loadReflectionContract({ url: server.url })).rejects.toMatchObject({
            kind: 'failed',
            message: expect.stringContaining('unreadable answer') as string,
        });
    });
});
