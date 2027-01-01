import type { ServerResponse } from 'node:http';
import { constants, createGzip } from 'node:zlib';

import { afterEach, describe, expect, it } from 'vitest';

import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { openStream, startSseServer, type SseServer } from '../support/sse-server.js';
import { waitFor } from '../support/wait-for.js';

let watched: ManagerWatch | undefined;
let server: SseServer | undefined;

afterEach(async () => {
    watched?.manager.disposeAll();
    await server?.close();
    watched = undefined;
    server = undefined;
});

const RECONNECT = { baseMs: 5, ceilingMs: 5, maxAttempts: 1, spread: 0 };

async function openedOn(
    answer: (response: ServerResponse) => void,
): Promise<{ watch: ManagerWatch; stream: SseServer }> {
    const stream = await startSseServer(answer);
    const watch = watchManager({ reconnect: RECONNECT });

    server = stream;
    watched = watch;
    await watch.manager.open({ transport: 'sse', connectionId: 'c', url: stream.url });

    return { watch, stream };
}

const WORDS = 'the compressed stream cannot be read: incorrect header check';

describe('a stream whose compression is broken', () => {
    it('says the answer cannot be read, and why, at each end', async () => {
        const { watch } = await openedOn((response) => {
            openStream(response, { 'content-encoding': 'gzip' });
            response.write('data: not packed at all\n\n');
        });

        await waitFor(() => {
            expect(watch.states.at(-1)).toMatchObject({ exhausted: true });
        });

        const said = watch.states.flatMap(({ reason, answer }) =>
            reason === undefined ? [] : [{ reason, answer }],
        );

        expect(said).toEqual([
            { reason: 'unreadable', answer: WORDS },
            { reason: 'unreadable', answer: WORDS },
        ]);
    });

    it('takes one cut short of its end as a stream that ended', async () => {
        const answers: ServerResponse[] = [];
        const { watch } = await openedOn((response) => {
            const packed = createGzip();

            answers.push(response);
            openStream(response, { 'content-encoding': 'gzip' });
            packed.on('data', (chunk: Buffer) => {
                response.write(chunk);
            });
            packed.write('data: first\n\n');
            packed.flush(constants.Z_SYNC_FLUSH);
        });

        await waitFor(() => {
            expect(watch.records.map((record) => record.data)).toContain('first');
        });
        answers[0]?.end();

        await waitFor(() => {
            expect(watch.states.map(({ state }) => state)).toContain('reconnecting');
        });
        expect(watch.states.filter(({ reason }) => reason !== undefined)).toEqual([]);
    });
});
