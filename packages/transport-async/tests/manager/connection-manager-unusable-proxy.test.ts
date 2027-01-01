import { afterEach, describe, expect, it } from 'vitest';

import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { startSseServer, type SseServer } from '../support/sse-server.js';
import { waitFor } from '../support/wait-for.js';

let watched: ManagerWatch | undefined;
let server: SseServer | undefined;

afterEach(async () => {
    watched?.manager.disposeAll();
    await server?.close();
    watched = undefined;
    server = undefined;
});

const ADDRESSES = [
    ['websocket', 'ws://127.0.0.1:9'],
    ['graphql', 'ws://127.0.0.1:9'],
    ['sse', 'http://127.0.0.1:9'],
    ['socketio', 'http://127.0.0.1:9'],
    ['mqtt', 'mqtt://127.0.0.1:9'],
    ['stomp', 'stomp://127.0.0.1:9'],
] as const;

/** One scheme no proxy speaks, and one address that is no URL. */
const PROXIES = ['ftp://127.0.0.1:1', 'no es url'];

const CASES = ADDRESSES.flatMap(([transport, url]) =>
    PROXIES.map((proxy) => ({ transport, url, proxy })),
);

describe('a proxy of the settings that cannot be used', () => {
    it.each(CASES)(
        'ends the open of $transport through "$proxy" as a proxy address, and closed',
        async ({ transport, url, proxy }) => {
            const watch = watchManager();

            watched = watch;

            await expect(
                watch.manager.open({ transport, connectionId: 'c', url, proxy: { url: proxy } }),
            ).rejects.toMatchObject({ name: 'SocketOpenError', reason: 'proxy-url' });

            const states = watch.states.map((push) => push.state);

            expect(states.at(0)).toBe('connecting');
            expect(states.at(-1)).toBe('closed');
        },
    );

    it('ends each return of a stream that finds it the same way, until the tries run out', async () => {
        const stream = await startSseServer();
        const watch = watchManager();
        const request: OpenConnectionRequest = {
            transport: 'sse',
            connectionId: 'c',
            url: stream.url,
            reconnect: { baseMs: 5, ceilingMs: 5, maxAttempts: 2, spread: 0 },
        };

        server = stream;
        watched = watch;
        await watch.manager.open({
            ...request,
            renew: () => Promise.resolve({ ...request, proxy: { url: 'ftp://127.0.0.1:1' } }),
        });
        stream.responses[0]?.end();

        await waitFor(() => {
            expect(watch.states.at(-1)).toMatchObject({ exhausted: true });
        });
        expect(watch.states.map((push) => push.reason)).toContain('proxy-url');
    });
});
