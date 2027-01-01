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

    it.each<[string, number, Record<string, string>, string]>([
        ['a page', 200, { 'content-type': 'text/html' }, '200 with content-type text/html'],
        ['no type', 200, {}, '200 with content-type none'],
        ['a 404', 404, { 'content-type': 'text/plain' }, '404, with content-type text/plain'],
        ['a 500', 500, {}, '500, with content-type none'],
        ['a 201', 201, { 'content-type': 'text/event-stream' }, '201, with content-type'],
        [
            'a coding nobody undoes',
            200,
            { 'content-type': 'text/event-stream', 'content-encoding': 'compress' },
            '200 with content-encoding compress',
        ],
    ])('refuses %s, saying what came', async (_, status, headers, said) => {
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
        expect(socketFailureReasonOf(error)).toBe('rejected');
        expect(serverAnswerOf(error)).toContain(`HTTP ${String(status)}`);
        expect(serverAnswerOf(error)).toContain('the reason why');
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
