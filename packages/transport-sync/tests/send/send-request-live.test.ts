import type { ServerResponse } from 'node:http';
import type { Transform } from 'node:stream';
import { constants, createBrotliCompress, createDeflate, createGzip } from 'node:zlib';
import type { StreamEvent } from '@mandor/event-stream';
import { afterEach, describe, expect, it } from 'vitest';

import type { LiveHead, LivePort } from '../../src/live/live-port.js';
import type { SyncRequest } from '../../src/request/sync-request.js';
import type { SyncResponse } from '../../src/response/sync-response.js';
import { sendRequest } from '../../src/send/send-request.js';
import { request } from '../support/cookie-fixtures.js';
import { startStreamServer, type StreamServer } from '../support/stream-server.js';

let server: StreamServer | undefined;

afterEach(async () => {
    await server?.close();
    server = undefined;
});

/** What a port was told, and a wait for the events it has yet to be told. */
function watching(maxEventBytes = 1024) {
    const heads: LiveHead[] = [];
    const events: StreamEvent[] = [];
    const waits: { count: number; resolve: () => void }[] = [];
    const seen = { oversized: 0, transferredBytes: 0 };
    const live: LivePort = {
        maxEventBytes,
        open: (head) => {
            heads.push(head);

            return {
                arrived: (piece) => {
                    events.push(...piece.events);
                    seen.transferredBytes = piece.transferredBytes;

                    for (const wait of waits.filter(({ count }) => events.length >= count)) {
                        wait.resolve();
                    }
                },
                oversize: () => {
                    seen.oversized += 1;
                },
            };
        },
    };

    function told(count: number): Promise<void> {
        return new Promise((resolve) => {
            if (events.length >= count) {
                resolve();

                return;
            }

            waits.push({ count, resolve });
        });
    }

    return { live, heads, events, seen, told };
}

function send(url: string, overrides: Partial<SyncRequest> = {}): Promise<SyncResponse> {
    return sendRequest(request(url, overrides), new AbortController().signal);
}

function textOf(response: SyncResponse): string {
    return response.body.kind === 'inline' ? Buffer.from(response.body.bytes).toString() : '';
}

const STREAM = { 'content-type': 'text/event-stream; charset=utf-8' };

function answerStream(response: ServerResponse): boolean {
    response.writeHead(200, STREAM);
    response.end('data: there\n\n');

    return true;
}

type Encoder = () => Transform & { flush: (done: () => void) => void };

const ENCODERS: [string, Encoder][] = [
    ['gzip', () => createGzip({ flush: constants.Z_SYNC_FLUSH })],
    ['deflate', () => createDeflate({ flush: constants.Z_SYNC_FLUSH })],
    ['br', () => createBrotliCompress({ flush: constants.BROTLI_OPERATION_FLUSH })],
];

describe('an event stream watched while it arrives', () => {
    it('tells the head and each event while the server still writes', async () => {
        server = await startStreamServer();
        const seen = watching();
        const sent = send(server.origin, { live: seen.live });
        const response = await server.asked();

        response.writeHead(200, { ...STREAM, 'x-stream': 'yes' });
        response.write('event: price\nid: 4\ndata: one\n\n');
        await seen.told(1);

        expect(seen.heads).toMatchObject([{ status: 200, statusText: 'OK', httpVersion: '1.1' }]);
        expect(seen.heads[0]?.headers).toContainEqual(['x-stream', 'yes']);
        expect(seen.events).toEqual([{ event: 'price', eventId: '4', data: 'one' }]);

        response.end('data: two\n\n');
        const whole = await sent;

        expect(seen.events).toHaveLength(2);
        expect(seen.seen.transferredBytes).toBe(whole.sizes.transferredBytes);
        expect(textOf(whole)).toBe('event: price\nid: 4\ndata: one\n\ndata: two\n\n');
    });

    it.each(ENCODERS)('tells the events of a %s body without its end', async (name, encoder) => {
        server = await startStreamServer();
        const seen = watching();
        const sent = send(server.origin, { live: seen.live });
        const response = await server.asked();
        const encoding = encoder();

        response.writeHead(200, { ...STREAM, 'content-encoding': name });
        encoding.pipe(response);
        encoding.write('data: early\n\n');
        encoding.flush(() => undefined);
        await seen.told(1);

        expect(seen.events).toEqual([{ data: 'early' }]);

        encoding.end('data: late\n\n');

        expect(textOf(await sent)).toBe('data: early\n\ndata: late\n\n');
        expect(seen.events).toHaveLength(2);
    });

    /** The timeout is the wait for the answer to start: a stream may last for hours after it. */
    it('lets a stream that started outlive the timeout of the request', async () => {
        server = await startStreamServer();
        const seen = watching();
        const timeouts = { connectMs: 5_000, totalMs: 400 };
        const sent = send(server.origin, { live: seen.live, timeouts });
        const response = await server.asked();

        response.writeHead(200, STREAM);
        response.write('data: early\n\n');
        await seen.told(1);
        // timing-policy: the clock of the request is the subject, and it has to run out.
        await new Promise((resolve) => setTimeout(resolve, 600));
        response.end('data: late\n\n');

        expect(textOf(await sent)).toBe('data: early\n\ndata: late\n\n');
    });

    it.each([
        ['a timeout that covers all of it', { timed: true }],
        ['nobody watching', undefined],
    ])('cuts the stream at the timeout with %s', async (_name, timed) => {
        server = await startStreamServer();
        const live = timed === undefined ? undefined : { ...watching().live, ...timed };
        const timeouts = { connectMs: 5_000, totalMs: 400 };
        const sent = send(server.origin, { live, timeouts });

        void server.asked().then((response) => {
            response.writeHead(200, STREAM);
            response.write('data: early\n\n');
        });

        await expect(sent).rejects.toMatchObject({ reason: 'timeout-total' });
    });

    it('says nothing of an answer that is no event stream, and reads it the same', async () => {
        server = await startStreamServer({
            '/': (response) => {
                response.writeHead(200, { 'content-type': 'text/plain' });
                response.end('data: plain\n\n');

                return true;
            },
        });
        const seen = watching();

        const response = await send(server.origin, { live: seen.live });

        expect(textOf(response)).toBe('data: plain\n\n');
        expect(seen.heads).toEqual([]);
    });

    it('reads no events out of an encoding it cannot undo', async () => {
        server = await startStreamServer({
            '/': (response) => {
                response.writeHead(200, { ...STREAM, 'content-encoding': 'compress' });
                response.end('data: not text\n\n');

                return true;
            },
        });
        const seen = watching();

        await send(server.origin, { live: seen.live });

        expect(seen.events).toEqual([]);
    });

    it('is told only the answer a redirect leads to', async () => {
        server = await startStreamServer({
            '/': (response) => {
                response.writeHead(302, { ...STREAM, location: '/there' });
                response.end('data: here\n\n');

                return true;
            },
            '/there': answerStream,
        });
        const seen = watching();

        await send(server.origin, { live: seen.live });

        expect(seen.heads.map((head) => head.status)).toEqual([200]);
        expect(seen.events).toEqual([{ data: 'there' }]);
    });

    it('is told a redirect that is not followed, as the answer it is', async () => {
        server = await startStreamServer({
            '/': (response) => {
                response.writeHead(302, { ...STREAM, location: '/there' });
                response.end('data: here\n\n');

                return true;
            },
        });
        const seen = watching();

        await send(server.origin, { live: seen.live, redirects: { follow: false, max: 5 } });

        expect(seen.events).toEqual([{ data: 'here' }]);
    });

    it('is told only the answer after a Digest challenge', async () => {
        server = await startStreamServer({
            '/': (response, { headers }) => {
                if (headers.authorization !== undefined) {
                    return answerStream(response);
                }

                response.writeHead(401, {
                    ...STREAM,
                    'www-authenticate': 'Digest realm="r", nonce="n", qop="auth", algorithm=MD5',
                });
                response.end('data: who\n\n');

                return true;
            },
        });
        const seen = watching();

        await send(server.origin, {
            live: seen.live,
            auth: { scheme: 'digest', username: 'u', password: 'p' },
        });

        expect(seen.heads.map((head) => head.status)).toEqual([200]);
        expect(seen.events).toEqual([{ data: 'there' }]);
    });

    it('leaves out an event past the limit, says so, and keeps the whole body', async () => {
        const body = 'data: a\n\ndata: far too large for it\n\ndata: b\n\n';

        server = await startStreamServer({
            '/': (response) => {
                response.writeHead(200, STREAM);
                response.end(body);

                return true;
            },
        });
        const seen = watching(8);

        const response = await send(server.origin, { live: seen.live });

        expect(seen.events).toEqual([{ data: 'a' }, { data: 'b' }]);
        expect(seen.seen.oversized).toBe(1);
        expect(textOf(response)).toBe(body);
    });

    it('watches nothing when the port turns the head down', async () => {
        server = await startStreamServer({ '/': answerStream });
        const asked: number[] = [];

        const response = await send(server.origin, {
            live: {
                maxEventBytes: 8,
                open: (head) => {
                    asked.push(head.status);

                    return undefined;
                },
            },
        });

        expect(asked).toEqual([200]);
        expect(textOf(response)).toBe('data: there\n\n');
    });
});
