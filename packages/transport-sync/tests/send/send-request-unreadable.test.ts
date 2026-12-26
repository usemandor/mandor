import net, { type AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import { sendRequest } from '../../src/send/send-request.js';
import type { SyncSendError } from '../../src/send/sync-send-error.js';
import { request } from '../support/cookie-fixtures.js';

let server: net.Server | undefined;

afterEach(async () => {
    await new Promise<void>((resolve) => {
        server?.close(() => {
            resolve();
        });
    });
    server = undefined;
});

/** A server that writes these bytes and hangs up, whatever HTTP makes of them. */
async function reasonOf(...answer: (Buffer | string)[]): Promise<string> {
    const started = net.createServer((socket) => {
        socket.on('error', () => undefined);
        socket.once('data', () => {
            socket.end(Buffer.concat(answer.map((part) => Buffer.from(part))));
        });
    });

    server = started;
    await new Promise<void>((resolve) => {
        started.listen(0, '127.0.0.1', resolve);
    });

    const { port } = started.address() as AddressInfo;
    const url = `http://127.0.0.1:${String(port)}/`;

    return sendRequest(request(url), new AbortController().signal).then(
        () => 'answered',
        (error: unknown) => (error as SyncSendError).reason,
    );
}

const OK = 'HTTP/1.1 200 OK\r\nConnection: close\r\n';

describe('a response that arrives wrong', () => {
    it.each([
        ['short of its content-length', [`${OK}Content-Length: 10\r\n\r\nhalf`]],
        ['cut inside a chunk', [`${OK}Transfer-Encoding: chunked\r\n\r\na\r\nhalf`]],
    ])('says the connection closed when it is %s', async (_what, answer) => {
        await expect(reasonOf(...answer)).resolves.toBe('closed');
    });

    it.each([
        ['a header name with a space', [`${OK}Bad Name: x\r\nContent-Length: 0\r\n\r\n`]],
        ['lines that end in a bare LF', ['HTTP/1.1 200 OK\nContent-Length: 0\n\n']],
        ['no HTTP at all', ['220 smtp.example ready\r\n']],
        ['a head past the limit', [`${OK}X-Long: ${'a'.repeat(400_000)}\r\n\r\n`]],
        ['a gzip that is none', [`${OK}Content-Encoding: gzip\r\nContent-Length: 4\r\n\r\nnope`]],
        ['a brotli that is none', [`${OK}Content-Encoding: br\r\nContent-Length: 4\r\n\r\nnope`]],
    ])('says it cannot be read when it has %s', async (_what, answer) => {
        await expect(reasonOf(...answer)).resolves.toBe('unreadable');
    });
});
