import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';

import type { SpillPort, SyncRequest } from '../../src/request/sync-request.js';
import type { SyncResponse } from '../../src/response/sync-response.js';
import { sendRequest } from '../../src/send/send-request.js';
import { SyncSendError } from '../../src/send/sync-send-error.js';
import { request } from '../support/cookie-fixtures.js';
import { memorySpill, type MemorySpill } from '../support/memory-spill.js';
import { startRawServer } from '../support/raw-server.js';

const servers: { close(): Promise<void> }[] = [];

afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.close()));
});

async function raw(...writes: (Buffer | string)[]): Promise<string> {
    const server = await startRawServer(...writes);

    servers.push(server);

    return server.url;
}

/** A server that writes its events and never ends; `closed` settles when the client hangs up. */
async function streaming(write: (response: ServerResponse) => void) {
    let hungUp: () => void = () => undefined;
    const closed = new Promise<void>((resolve) => {
        hungUp = resolve;
    });
    const server = createServer((_incoming, outgoing) => {
        outgoing.on('close', hungUp);
        write(outgoing);
    });

    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    servers.push({
        close: () =>
            new Promise<void>((resolve) => {
                server.closeAllConnections();
                server.close(() => {
                    resolve();
                });
            }),
    });

    return { url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/`, closed };
}

function events(response: ServerResponse): void {
    response.writeHead(200, { 'content-type': 'text/event-stream', 'x-stream': 'yes' });
    response.write('data: one\n\n');
}

/** A port that spills every body at once, and says when its first byte reached the spill. */
function spilling() {
    const opened: MemorySpill[] = [];
    let arrived: () => void = () => undefined;
    const first = new Promise<void>((resolve) => {
        arrived = resolve;
    });
    const port: SpillPort = {
        thresholdBytes: 1,
        open: () => {
            const spill = memorySpill();

            opened.push(spill);

            return Promise.resolve({
                ...spill,
                write: async (chunk) => {
                    await spill.write(chunk);
                    arrived();
                },
            });
        },
    };

    return { port, opened, first };
}

function send(
    url: string,
    overrides: Partial<SyncRequest> = {},
    signal = new AbortController().signal,
): Promise<SyncResponse> {
    return sendRequest(request(url, overrides), signal);
}

async function failureOf(sent: Promise<SyncResponse>): Promise<SyncSendError> {
    const error = await sent.then(
        () => undefined,
        (thrown: unknown) => thrown,
    );

    if (!(error instanceof SyncSendError)) {
        throw new Error('the send should have failed with a SyncSendError');
    }

    return error;
}

function textOf(response: SyncResponse | undefined): string | undefined {
    return response?.body.kind === 'inline'
        ? Buffer.from(response.body.bytes).toString('utf8')
        : undefined;
}

const HEAD = 'HTTP/1.1 201 Made\r\nx-kept: yes\r\n';

describe('a response that does not arrive whole', () => {
    it('keeps head and body when the server hangs up before the length it announced', async () => {
        const url = await raw(`${HEAD}content-length: 100\r\n\r\n`, 'the start');

        const error = await failureOf(send(url));

        expect(error.reason).toBe('closed');
        expect(error.response).toMatchObject({
            status: 201,
            statusText: 'Made',
            headers: [
                ['x-kept', 'yes'],
                ['content-length', '100'],
            ],
            sizes: { bodyBytes: 9, transferredBytes: 9 },
        });
        expect(textOf(error.response)).toBe('the start');
        expect(error.response?.timings.totalMs).toBeGreaterThan(0);
    });

    it('keeps the chunks of a chunked body cut before its last one', async () => {
        const url = await raw(
            `${HEAD}transfer-encoding: chunked\r\n\r\n`,
            '4\r\nwhat\r\n',
            '6\r\n came \r\n',
        );

        const error = await failureOf(send(url));

        expect(error.reason).toBe('closed');
        expect(textOf(error.response)).toBe('what came ');
    });

    /** With no length and no chunks, hanging up is how HTTP says the body ended. */
    it('takes a close as the end of a body that announced none', async () => {
        const url = await raw(`${HEAD}connection: close\r\n\r\n`, 'all of it');

        const response = await send(url);

        expect(textOf(response)).toBe('all of it');
    });

    it('keeps what a cut gzip body decodes to', async () => {
        const wire = gzipSync(Buffer.from('decoded as far as it came'.repeat(200)));
        const url = await raw(
            `${HEAD}content-encoding: gzip\r\ncontent-length: ${String(wire.length)}\r\n\r\n`,
            wire.subarray(0, wire.length - 12),
        );

        const error = await failureOf(send(url));
        const text = textOf(error.response);

        expect(error.reason).toBe('closed');
        expect(text?.startsWith('decoded as far as it came')).toBe(true);
        expect(error.response?.sizes.bodyBytes).toBe(text?.length);
        expect(error.response?.sizes.transferredBytes).toBe(wire.length - 12);
    });

    it('keeps what decoded before an encoding broke', async () => {
        const wire = gzipSync(Buffer.from('whole but for its checksum'));

        wire.writeUInt32LE(0, wire.length - 8);
        const url = await raw(
            `${HEAD}content-encoding: gzip\r\ncontent-length: ${String(wire.length)}\r\n\r\n`,
            wire,
        );

        const error = await failureOf(send(url));

        expect(error.reason).toBe('unreadable');
        expect(error.response?.status).toBe(201);
    });

    it('carries no response when the server hangs up before the head', async () => {
        const url = await raw('HTTP/1.1 200 OK\r\ncontent-le');

        const error = await failureOf(send(url));

        expect(error.response).toBeUndefined();
    });

    it('says where it came through when the cut one followed a redirect', async () => {
        const cut = await raw(`${HEAD}content-length: 100\r\n\r\n`, 'the start');
        const url = await raw(
            `HTTP/1.1 302 Found\r\nlocation: ${cut}\r\ncontent-length: 0\r\nconnection: close\r\n\r\n`,
        );

        const error = await failureOf(send(url));

        expect(error.response?.status).toBe(201);
        expect(error.response?.redirects).toMatchObject([{ status: 302, from: url, to: cut }]);
    });

    it('keeps the cookies the head of a cut response set', async () => {
        const url = await raw(`${HEAD}set-cookie: a=1\r\ncontent-length: 100\r\n\r\n`, 'the start');
        const stored: string[] = [];

        await failureOf(
            send(url, {
                cookies: {
                    header: () => Promise.resolve(null),
                    store: (_url, lines) => {
                        stored.push(...lines);

                        return Promise.resolve();
                    },
                },
            }),
        );

        expect(stored).toEqual(['a=1']);
    });

    it('keeps the events of a stream that was cancelled, and hangs up', async () => {
        const server = await streaming(events);
        const spill = spilling();
        const controller = new AbortController();
        const sent = failureOf(send(server.url, { spill: spill.port }, controller.signal));

        await spill.first;
        controller.abort();
        const error = await sent;

        await server.closed;

        expect(error.reason).toBe('aborted');
        expect(error.response?.status).toBe(200);
        expect(error.response?.body).toMatchObject({
            kind: 'spilled',
            ref: 'spill-ref',
            bytes: 11,
        });
        expect(spill.opened.map((one) => one.written().toString())).toEqual(['data: one\n\n']);
        expect(spill.opened[0]?.aborted()).toBe(false);
    });

    it('keeps what had arrived when the total time runs out', async () => {
        const server = await streaming(events);

        const error = await failureOf(
            send(server.url, { timeouts: { connectMs: 2_000, totalMs: 1_000 } }),
        );

        await server.closed;

        expect(error.reason).toBe('timeout-total');
        expect(textOf(error.response)).toBe('data: one\n\n');
    });

    it('keeps the body up to the largest allowed, and hangs up', async () => {
        const server = await streaming((response) => {
            response.writeHead(200);
            response.write('0123456789');
        });

        const error = await failureOf(send(server.url, { maxResponseBytes: 4 }));

        await server.closed;

        expect(error.reason).toBe('too-large');
        expect(textOf(error.response)).toBe('0123');
        expect(error.response?.sizes.bodyBytes).toBe(4);
    });

    it('leaves no spill open when the response cut had none to keep', async () => {
        const url = await raw(`${HEAD}content-length: 100\r\n\r\n`);
        const spill = spilling();

        const error = await failureOf(send(url, { spill: spill.port }));

        expect(textOf(error.response)).toBe('');
        expect(spill.opened).toEqual([]);
    });
});
