import { afterEach, describe, expect, it } from 'vitest';

import { SseSendError } from '../../src/sse/sse-send-error.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import {
    openStream,
    startSseServer,
    type SseAnswer,
    type SseServer,
} from '../support/sse-server.js';
import { waitFor } from '../support/wait-for.js';

const RECONNECT = { baseMs: 5, ceilingMs: 10, maxAttempts: Number.POSITIVE_INFINITY, spread: 0 };

let server: SseServer | undefined;
let watched: ManagerWatch | undefined;

afterEach(async () => {
    watched?.manager.disposeAll();
    await server?.close();
    server = undefined;
    watched = undefined;
});

/** A manager with one stream open against a server that answers as given. */
async function connected(answer?: SseAnswer, headers?: Record<string, string>) {
    server = await startSseServer(answer);
    watched = watchManager({ reconnect: RECONNECT });
    await watched.manager.open({
        connectionId: 'feed',
        transport: 'sse',
        url: server.url,
        headers,
    });

    return { server, watched };
}

/** Says `first` to the first request and ends it; every later one is left open. */
function endingFirst(first: string): SseAnswer {
    return (response, _, turn) => {
        openStream(response);

        if (turn === 0) {
            response.end(first);
        }
    };
}

describe('server-sent events through the manager', () => {
    it('records each event with its name and its id', async () => {
        const { watched } = await connected((response) => {
            openStream(response);
            response.write('event: price\nid: 7\ndata: a\n\ndata: b\n\n');
        });

        await waitFor(() => {
            expect(watched.records).toHaveLength(2);
        });
        expect(watched.records).toMatchObject([
            { direction: 'in', data: 'a', event: 'price', eventId: '7' },
            { direction: 'in', data: 'b' },
        ]);
        expect(watched.records[1]).not.toHaveProperty('eventId');
    });

    it('refuses to send, and records nothing as sent', async () => {
        const { watched } = await connected();

        await expect(watched.manager.send({ connectionId: 'feed', data: 'x' })).rejects.toThrow(
            SseSendError,
        );
        expect(watched.records).toEqual([]);
    });

    it('dials a stream the server ended again, asking for what follows its last id', async () => {
        const { server, watched } = await connected(endingFirst('id: 41\ndata: a\n\n'));

        await waitFor(() => {
            expect(watched.states.filter((push) => push.state === 'open')).toHaveLength(2);
        });

        expect(watched.states.map((push) => push.state)).toEqual([
            'connecting',
            'open',
            'closed',
            'reconnecting',
            'connecting',
            'open',
        ]);
        expect(server.requests[0]?.headers).not.toHaveProperty('last-event-id');
        expect(server.requests[1]?.headers['last-event-id']).toBe('41');
    });

    it('says what a stream resumed after, only on the open that asked for it', async () => {
        const { watched } = await connected(endingFirst('id: 41\ndata: a\n\n'), {
            'Last-Event-ID': '3',
        });

        await waitFor(() => {
            expect(watched.states.filter((push) => push.state === 'open')).toHaveLength(2);
        });

        const [first, second] = watched.states.filter((push) => push.state === 'open');

        expect(first).not.toHaveProperty('resumedAfter');
        expect(second).toMatchObject({ resumedAfter: '41' });
    });

    it('says the wait before a new stream only when the server had a say in it', async () => {
        const { watched } = await connected((response, _, turn) => {
            openStream(response);

            if (turn < 2) {
                response.end(turn === 0 ? '' : 'retry: 300\n\n');
            }
        });

        await waitFor(() => {
            expect(watched.states.filter((push) => push.state === 'reconnecting')).toHaveLength(2);
        });

        const [unasked, asked] = watched.states.filter((push) => push.state === 'reconnecting');

        expect(unasked).not.toHaveProperty('waitMs');
        expect(asked).toMatchObject({ waitMs: 300 });
    });

    it('starts from the id the person wrote, and goes on from the ones of the stream', async () => {
        const { server } = await connected(endingFirst('id: 8\n\n'), { 'Last-Event-ID': '3' });

        await waitFor(() => {
            expect(server.requests).toHaveLength(2);
        });
        expect(server.requests.map((request) => request.headers['last-event-id'])).toEqual([
            '3',
            '8',
        ]);
    });

    /** The server asked once; the stream after it says nothing and the wait still holds. */
    it('waits at least what the server asked, on this attempt and on the next', async () => {
        const { server } = await connected((response, _, turn) => {
            openStream(response);

            if (turn < 2) {
                response.end(turn === 0 ? 'retry: 300\n\n' : '');
            }
        });

        await waitFor(() => {
            expect(server.requests).toHaveLength(3);
        });

        const [first = 0, second = 0, third = 0] = server.arrivals;

        // A timer can fire a millisecond before its time on the clock read here.
        expect(second - first).toBeGreaterThanOrEqual(295);
        expect(third - second).toBeGreaterThanOrEqual(295);
    });

    it('does not dial again once the server answers that there is nothing more', async () => {
        const { server, watched } = await connected((response, _, turn) => {
            if (turn === 0) {
                openStream(response);
                response.end();

                return;
            }

            response.writeHead(204);
            response.end();
        });

        await waitFor(() => {
            expect(watched.states.filter((push) => push.state === 'closed')).toHaveLength(3);
        });
        // timing-policy: an attempt that must not happen has no condition to wait on.
        await new Promise((resolve) => setTimeout(resolve, 100));

        expect(server.requests).toHaveLength(2);
        expect(watched.states.map((push) => push.state)).toEqual([
            'connecting',
            'open',
            'closed',
            'reconnecting',
            'connecting',
            'closed',
            'closed',
        ]);
        // No retry follows to explain it: the last push says why no one dials again.
        expect(watched.states.at(-1)).toMatchObject({ reason: 'no-content' });
        expect(watched.states.every((push) => !('exhausted' in push))).toBe(true);
        await expect(watched.manager.send({ connectionId: 'feed', data: 'x' })).rejects.toThrow(
            'feed',
        );
    });

    /** Asked for again after the same id, the server would send the same event once more. */
    it('ends the tries on an event larger than the connection admits, and says why', async () => {
        server = await startSseServer((response) => {
            openStream(response);
            response.write(`id: 1\ndata: ${'a'.repeat(9)}\n\n`);
        });
        watched = watchManager({ reconnect: RECONNECT });
        await watched.manager.open({
            connectionId: 'feed',
            transport: 'sse',
            url: server.url,
            maximumMessageSizeBytes: 8,
        });

        await waitFor(() => {
            expect(watched?.states.at(-1)?.state).toBe('error');
        });
        // timing-policy: an attempt that must not happen has no condition to wait on.
        await new Promise((resolve) => setTimeout(resolve, 100));

        expect(server.requests).toHaveLength(1);
        expect(watched.states.map((push) => push.state)).toEqual([
            'connecting',
            'open',
            'closed',
            'error',
        ]);
        expect(watched.states.at(-1)).toMatchObject({ reason: 'too-large' });
        expect(watched.states.every((push) => !('exhausted' in push))).toBe(true);
    });

    it('cuts the socket when the person closes the connection', async () => {
        const { server, watched } = await connected();

        await watched.manager.close({ connectionId: 'feed' });

        await waitFor(() => {
            expect(server.gone()).toBe(1);
            expect(watched.states.at(-1)?.state).toBe('closed');
        });
        expect(server.requests).toHaveLength(1);
    });

    it.each([
        [204, 'an answer of no content', 'no-content'],
        [404, 'a missing address', 'rejected'],
    ])('turns down the open of %i, %s, and dials once', async (status, _, reason) => {
        server = await startSseServer((response) => {
            response.writeHead(status);
            response.end();
        });
        watched = watchManager({ reconnect: RECONNECT });

        await expect(
            watched.manager.open({ connectionId: 'feed', transport: 'sse', url: server.url }),
        ).rejects.toMatchObject({ reason, closure: undefined });
        expect(server.requests).toHaveLength(1);
    });
});
