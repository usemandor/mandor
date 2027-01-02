import type { ServerHttp2Stream } from 'node:http2';

import { describe, expect, it } from 'vitest';

import type { CallReport } from '../../src/call/call-report.js';
import { ECHO } from '../support/echo-contract.js';
import { frameOf, reply, startRawServer, startTcpServer } from '../support/raw-server.js';
import { messagesOf, runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

function textFrame(text: string, compressed = false): Buffer {
    return frameOf(ECHO.encode('t.Msg', JSON.stringify({ text })), compressed);
}

/** One call to an HTTP/2 server that answers as `handle` says. */
async function answeredBy(handle: (stream: ServerHttp2Stream) => void) {
    const server = await started(startRawServer(handle));
    const run = runCall('Split', { url: server.url });

    run.call.send('{}');

    return { end: await run.end, reports: run.reports };
}

/** One call to a port that reads the request and then says `answer` and hangs up. */
async function hungUpBy(answer: string) {
    const server = await started(
        startTcpServer((socket) => {
            socket.once('data', () => socket.end(answer));
        }),
    );
    const run = runCall('Unary', { url: server.url });

    run.call.send('{}');

    return run.end;
}

function unreadableOf(reports: readonly CallReport[]) {
    return reports.filter((report) => report.kind === 'unreadable');
}

describe('a message marked as compressed that cannot be opened', () => {
    const unnamed = 'the message is marked as compressed and no compression was named';

    it.each([
        [undefined, unnamed],
        ['br', 'the message is compressed with "br", which is not known'],
    ])('is an internal error of this end, under the encoding %s', async (encoding, reason) => {
        const { end, reports } = await answeredBy((stream) => {
            const head = encoding === undefined ? {} : { 'grpc-encoding': encoding };

            reply(stream, { head, body: textFrame('a', true) });
        });

        expect(end).toMatchObject({
            code: 13,
            name: 'INTERNAL',
            message: `A message could not be opened: ${reason}`,
            source: 'client',
        });
        expect(unreadableOf(reports)).toEqual([expect.objectContaining({ reason })]);
    });
});

describe('a compression flag gRPC does not have', () => {
    it('is an internal error, and the message is still shown', async () => {
        const frames = [textFrame('a'), textFrame('b')];

        frames[0]?.writeUInt8(2, 0);
        frames[1]?.writeUInt8(3, 0);

        const { end, reports } = await answeredBy((stream) => {
            reply(stream, { body: Buffer.concat(frames) });
        });

        expect(end).toMatchObject({
            code: 13,
            message: 'A message is marked with compression flag 2, which gRPC does not have',
            source: 'client',
        });
        expect(messagesOf(reports)).toHaveLength(2);
    });
});

describe('a grpc-status that is not a number', () => {
    it.each(['abc', '', '1.5'])('is unknown and quotes %o', async (status) => {
        const { end } = await answeredBy((stream) => {
            reply(stream, { trailers: { 'grpc-status': status } });
        });

        expect(end).toMatchObject({
            code: 2,
            name: 'UNKNOWN',
            message: `The server sent a grpc-status that is not a number: "${status}"`,
            source: 'client',
        });
    });

    it('keeps the words the server sent with it', async () => {
        const { end } = await answeredBy((stream) => {
            reply(stream, { trailers: { 'grpc-status': 'abc', 'grpc-message': 'no%20luck' } });
        });

        expect(end.message).toBe(
            'The server sent a grpc-status that is not a number: "abc" (no luck)',
        );
    });

    it('is not read from a trailer whose value is its name', async () => {
        const { end } = await answeredBy((stream) => {
            reply(stream, { trailers: { 'x-note': 'grpc-status', 'grpc-status': '0' } });
        });

        expect(end).toMatchObject({ code: 0, source: 'server' });
    });

    it('leaves a number outside the table as the server said it', async () => {
        const { end } = await answeredBy((stream) => {
            reply(stream, { trailers: { 'grpc-status': '99' } });
        });

        expect(end).toMatchObject({ code: 99, name: '99', source: 'server' });
    });
});

describe('an answer that is not gRPC', () => {
    it.each([
        ['text/html', 'content-type "text/html"'],
        ['application/grpc-web', 'content-type "application/grpc-web"'],
        [undefined, 'no content-type'],
    ])('is unknown and says what answered with %s', async (contentType, said) => {
        const { end, reports } = await answeredBy((stream) => {
            const type = contentType === undefined ? {} : { 'content-type': contentType };

            stream.respond({ ':status': 200, ...type });
            stream.end('<h1>x</h1>');
        });

        expect(end).toMatchObject({
            code: 2,
            name: 'UNKNOWN',
            message: `What answered is not gRPC: HTTP 200 with ${said}`,
            source: 'client',
            http: { status: 200, contentType },
        });
        expect(unreadableOf(reports)).toEqual([]);
    });

    it('is said of a body too short to look like a message, which is no message cut', async () => {
        const { end, reports } = await answeredBy((stream) => {
            stream.respond({ ':status': 200, 'content-type': 'text/plain' });
            stream.end('ok');
        });

        expect(end).toMatchObject({ code: 2, source: 'client' });
        expect(unreadableOf(reports)).toEqual([]);
    });

    it.each(['application/grpc+proto', 'application/grpc;charset=utf-8'])(
        'is not said of %s',
        async (contentType) => {
            const { end } = await answeredBy((stream) => {
                reply(stream, { head: { 'content-type': contentType }, body: textFrame('a') });
            });

            expect(end).toMatchObject({ code: 0, source: 'server' });
            expect(end.http).toBeUndefined();
        },
    );
});

describe('a last message cut in half', () => {
    const halved = textFrame('halved').subarray(0, 9);
    const body = Buffer.concat([textFrame('whole'), halved]);
    const cut = {
        kind: 'unreadable',
        size: 4,
        base64: halved.subarray(5).toString('base64'),
        reason: 'the response ended in the middle of a message',
    };

    it('is not an OK, and what came of it is told', async () => {
        const { end, reports } = await answeredBy((stream) => {
            reply(stream, { body });
        });

        expect(end).toMatchObject({
            code: 13,
            name: 'INTERNAL',
            message: 'The response ended in the middle of a message',
            source: 'client',
        });
        expect(messagesOf(reports)).toEqual([{ text: 'whole' }]);
        expect(unreadableOf(reports)).toEqual([cut]);
    });

    it('leaves the error of the server as it is, and still tells what came', async () => {
        const { end, reports } = await answeredBy((stream) => {
            reply(stream, { body, trailers: { 'grpc-status': '8' } });
        });

        expect(end).toMatchObject({ code: 8, source: 'server' });
        expect(unreadableOf(reports)).toEqual([cut]);
    });
});

describe('a port that does not speak HTTP/2', () => {
    it.each(['HTTP/1.1 400 Bad Request\r\ncontent-length: 2\r\n\r\nno', 'SSH-2.0-x\r\n'])(
        'is told by what it answers: %o',
        async (answer) => {
            expect(await hungUpBy(answer)).toMatchObject({
                code: 14,
                message: 'What answered does not speak HTTP/2',
                failure: 'no-http2',
            });
        },
    );

    /** A TLS port does exactly this to a plain connection: only what was seen is said. */
    it('says of one that hangs up without a word that it did not answer', async () => {
        expect(await hungUpBy('')).toMatchObject({
            code: 14,
            message: 'The connection was closed before any HTTP/2',
            failure: 'unanswered',
        });
    });
});

describe('a connection that failed', () => {
    it('is told by its cause, without the noise of the library', async () => {
        const run = runCall('Unary', { url: 'grpc://127.0.0.1:1' });

        expect((await run.end).message).toBe('connect ECONNREFUSED 127.0.0.1:1');
    });
});
