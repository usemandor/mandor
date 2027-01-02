import { randomBytes } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { pipeline, Readable } from 'node:stream';
import { createGzip } from 'node:zlib';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { SseClient } from '../../src/sse/sse-client.js';
import { SseUnreadableError } from '../../src/sse/sse-unreadable-error.js';
import { packed, type Packed } from '../support/packed.js';
import { openStream, startSseServer, type SseServer } from '../support/sse-server.js';
import { watchSse, type SseWatch } from '../support/sse-watch.js';
import { waitFor } from '../support/wait-for.js';

let server: SseServer | undefined;
let watched: SseWatch | undefined;

afterEach(async () => {
    watched?.client.dispose();
    await server?.close();
    watched = undefined;
    server = undefined;
});

const EVENTS = [Buffer.from('data: uno\n\n'), Buffer.from('data: dos\n\n')];

/** One way the two events and the end of the stream reach the client. */
type Send = (
    response: ServerResponse,
    stream: Packed,
    seen: () => Promise<void>,
) => Promise<void> | void;

const SENDS: Record<string, { send: Send; cut: boolean }> = {
    'with the end': {
        cut: false,
        send: (response, { wire, tail }) => {
            response.end(Buffer.concat([...wire, tail]));
        },
    },
    'apart from the end': {
        cut: false,
        send: async (response, { wire: [first, second], tail }, seen) => {
            response.write(first);
            await seen();
            response.write(second);
            response.end(tail);
        },
    },
    'with the cut of the line': {
        cut: true,
        send: (response, { wire }) => {
            response.write(Buffer.concat(wire), () => response.socket?.end());
        },
    },
    'just before the socket is torn down': {
        cut: true,
        send: async (response, { wire: [first, second] }, seen) => {
            response.write(first);
            await seen();
            response.write(second, () => setImmediate(() => response.socket?.destroy()));
        },
    },
};

/** Opens a stream the server answers in that coding, and gives the answer to write on. */
async function opened(coding: string): Promise<{ watch: SseWatch; response: ServerResponse }> {
    const headers: Record<string, string> = coding === '' ? {} : { 'content-encoding': coding };

    server = await startSseServer((response) => {
        openStream(response, headers);
    });

    const watch = watchSse(server.url);

    watched = watch;
    watch.client.open();
    await waitFor(() => {
        expect(watch.client.state).toBe('open');
    });

    const [response] = server.responses;

    if (response === undefined) {
        throw new Error('the stream opened with no answer to write on');
    }

    return { watch, response };
}

async function closed(watch: SseWatch, code: number): Promise<void> {
    await waitFor(() => {
        expect(watch.closes).toEqual([code]);
    });
}

describe.each(['', 'gzip', 'deflate', 'br', 'zstd'])('a stream coded as "%s"', (coding) => {
    it.each(Object.entries(SENDS))(
        'shows every event sent %s, then says how it stopped',
        async (_, { send, cut }) => {
            const { watch, response } = await opened(coding);

            await send(response, await packed(coding, EVENTS), () =>
                waitFor(() => {
                    expect(watch.messages).toHaveLength(1);
                }),
            );
            await closed(watch, cut ? 1006 : 200);

            expect(watch.messages.map((message) => message.data)).toEqual(['uno', 'dos']);
            expect(watch.errors).toHaveLength(cut ? 1 : 0);
            expect(watch.errors.filter((error) => error instanceof SseUnreadableError)).toEqual([]);
        },
    );
});

describe('a coded stream that is cut', () => {
    it('undoes two codings before it says the cut', async () => {
        const { watch, response } = await opened('gzip, br');
        const { wire } = await packed('br', (await packed('gzip', EVENTS)).wire);

        response.write(Buffer.concat(wire), () => response.socket?.end());
        await closed(watch, 1006);

        expect(watch.messages.map((message) => message.data)).toEqual(['uno', 'dos']);
        expect(watch.errors).toHaveLength(1);
    });

    it('still says a broken coding cannot be read', async () => {
        const { watch, response } = await opened('gzip');

        response.write('data: not packed at all\n\n', () => response.socket?.end());
        await closed(watch, 1006);

        expect(watch.messages).toEqual([]);
        expect(watch.errors).toEqual([expect.any(SseUnreadableError)]);
    });
});

const BLOCKS = 3200;
const ONE_MIB = 1024 * 1024;

/** 64 KiB events of noise, so the wire carries about as much as it opens into. */
function* noise(): Generator<string> {
    const block = `data: ${randomBytes(48 * 1024).toString('base64')}\n\n`;

    for (let at = 0; at < BLOCKS; at += 1) {
        yield block;
    }
}

describe('a long compressed stream', () => {
    it('is read without piling up 200 MB of it', async () => {
        server = await startSseServer((response) => {
            openStream(response, { 'content-encoding': 'gzip' });
            pipeline(Readable.from(noise()), createGzip({ level: 1 }), response, () => undefined);
        });

        const before = process.memoryUsage().arrayBuffers;
        let heard = 0;
        let peak = 0;
        const client = new SseClient(server.url, {
            onState: () => undefined,
            onMessage: () => {
                heard += 1;
                peak = Math.max(peak, process.memoryUsage().arrayBuffers - before);
            },
            onClose: () => undefined,
            onError: () => undefined,
        });

        client.open();
        await vi.waitFor(
            () => {
                expect(client.state).toBe('closed');
            },
            { interval: 50, timeout: 60_000 },
        );

        expect(heard).toBe(BLOCKS);
        expect(peak).toBeLessThan(100 * ONE_MIB);
    }, 90_000);
});
