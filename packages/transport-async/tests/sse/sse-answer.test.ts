import { brotliCompressSync, gzipSync, zstdCompressSync } from 'node:zlib';

import { afterEach, describe, expect, it } from 'vitest';

import { serverAnswerOf } from '../../src/client/server-answer.js';
import { socketFailureReasonOf } from '../../src/client/socket-failure-reason.js';
import { SseRefusedError } from '../../src/sse/sse-refused-error.js';
import {
    openStream,
    startSseServer,
    type SseAnswer,
    type SseServer,
} from '../support/sse-server.js';
import { watchSse } from '../support/sse-watch.js';
import { waitFor } from '../support/wait-for.js';

let server: SseServer | undefined;

afterEach(async () => {
    await server?.close();
    server = undefined;
});

async function dialed(answer: SseAnswer) {
    server = await startSseServer(answer);

    const watched = watchSse(server.url);

    watched.client.open();

    return watched;
}

type Refused = {
    status: number;
    headers: Record<string, string>;
    reason: string;
    said: string;
};

describe('what an answer has to be to open a stream', () => {
    it.each(['text/event-stream', 'Text/Event-Stream; charset=utf-8'])(
        'opens on a 200 of %s',
        async (type) => {
            const watched = await dialed((response) => {
                openStream(response, { 'content-type': type });
            });

            await waitFor(() => {
                expect(watched.states).toEqual(['connecting', 'open']);
            });
            watched.client.dispose();
        },
    );

    it.each<[string, Refused]>([
        [
            'a page',
            {
                status: 200,
                headers: { 'content-type': 'text/html' },
                reason: 'not-stream',
                said: '200 with content-type text',
            },
        ],
        [
            'no type',
            { status: 200, headers: {}, reason: 'not-stream', said: '200 with content-type none' },
        ],
        [
            'a 401',
            {
                status: 401,
                headers: {},
                reason: 'unauthorized',
                said: '401, with content-type none',
            },
        ],
        [
            'a redirect',
            {
                status: 307,
                headers: { location: '/there' },
                reason: 'redirected',
                said: '307, with content-type none',
            },
        ],
        [
            'a 404',
            {
                status: 404,
                headers: { 'content-type': 'text/plain' },
                reason: 'rejected',
                said: '404, with content-type text',
            },
        ],
        [
            'a 500',
            { status: 500, headers: {}, reason: 'rejected', said: '500, with content-type none' },
        ],
        [
            'a 201',
            {
                status: 201,
                headers: { 'content-type': 'text/event-stream' },
                reason: 'rejected',
                said: '201, with content-type',
            },
        ],
    ])('refuses %s, saying what came', async (_, { status, headers, reason, said }) => {
        const watched = await dialed((response) => {
            response.writeHead(status, headers);
            response.end('the reason why');
        });

        await waitFor(() => {
            expect(watched.closes).toEqual([status]);
        });

        const [error] = watched.errors;

        expect(watched.states).toEqual(['connecting', 'error', 'closed']);
        expect(error).toBeInstanceOf(SseRefusedError);
        expect(error?.message).toContain(said);
        expect(socketFailureReasonOf(error)).toBe(reason);
        expect(serverAnswerOf(error)).toContain(`HTTP ${String(status)}`);
        expect(serverAnswerOf(error)).toContain('the reason why');
        expect(watched.messages).toEqual([]);
    });

    it.each<[number, string, (text: string) => Buffer]>([
        [404, 'gzip', gzipSync],
        [200, 'br', brotliCompressSync],
        [401, 'zstd', zstdCompressSync],
    ])('reads what a %d packed with %s says', async (status, coding, pack) => {
        const watched = await dialed((response) => {
            response.writeHead(status, {
                'content-type': 'text/plain',
                'content-encoding': coding,
            });
            response.end(pack('the reason why'));
        });

        await waitFor(() => {
            expect(watched.closes).toEqual([status]);
        });
        expect(serverAnswerOf(watched.errors[0])).toContain('the reason why');
    });

    /** Bytes nothing here decodes are no words, and an answer that never ends is not waited for. */
    it('says a stream in a coding nothing undoes cannot be read, without its bytes', async () => {
        const watched = await dialed((response) => {
            openStream(response, { 'content-encoding': 'compress' });
            response.write('packed bytes');
        });

        await waitFor(() => {
            expect(watched.closes).toEqual([200]);
        });

        const [error] = watched.errors;

        expect(watched.states).toEqual(['connecting', 'error', 'closed']);
        expect(socketFailureReasonOf(error)).toBe('unreadable');
        expect(error?.message).toContain('200 with content-encoding compress');
        expect(serverAnswerOf(error)).toContain('content-encoding: compress');
        expect(serverAnswerOf(error)).not.toContain('packed bytes');
        expect(watched.messages).toEqual([]);
    });

    it('admits a coding that says there is none', async () => {
        const watched = await dialed((response) => {
            openStream(response, { 'content-encoding': 'identity' });
        });

        await waitFor(() => {
            expect(watched.client.state).toBe('open');
        });
        watched.client.dispose();
    });

    it('closes without being in error when the server asks not to be dialed again', async () => {
        const watched = await dialed((response) => {
            response.writeHead(204);
            response.end();
        });

        await waitFor(() => {
            expect(watched.closes).toEqual([204]);
        });
        expect(watched.states).toEqual(['connecting', 'closed']);
        expect(watched.errors.map((error) => error.message)).toEqual([
            expect.stringContaining('204'),
        ]);
        expect(socketFailureReasonOf(watched.errors[0])).toBe('no-content');
    });

    it('says nothing more of a refusal closed while it was being read', async () => {
        const watched = await dialed((response) => {
            response.writeHead(404);
            response.write('never ends');
        });

        await waitFor(() => {
            expect(server?.requests).toHaveLength(1);
        });
        // timing-policy: nothing tells when the head of the answer reached the client.
        await new Promise((resolve) => setTimeout(resolve, 150));
        watched.client.close();

        await waitFor(() => {
            expect(watched.closes).toHaveLength(1);
            expect(server?.gone()).toBe(1);
        });
        expect(watched.errors).toEqual([]);
        expect(watched.states).toEqual(['connecting', 'closing', 'closed']);
    });
});
