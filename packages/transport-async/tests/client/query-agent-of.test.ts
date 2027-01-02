import { afterEach, describe, expect, it, vi } from 'vitest';

import type { EngineTransport } from '../../src/client/socketio-dial.js';
import type { SocketIoVersion } from '../../src/client/socketio-version.js';
import { startTunnelProxy, type Closable } from '../support/network-servers.js';
import { socketIoDialBench, transportsOf } from '../support/socketio-dial-bench.js';
import { startSocketIoServer } from '../support/socketio-server.js';
import { startSocketIoV2Server } from '../support/socketio-v2-server.js';

/** A query no object can carry: a name twice, and between its values another one. */
const WRITTEN = 'b=0&a=1&a=2&f%5Bx%5D=1%262&t=mine&flag';

/** What each way of dialling goes through, and whether it asks again with its session. */
const WAYS: [EngineTransport, { transports: string[]; session: boolean }][] = [
    ['polling-only', { transports: ['polling'], session: true }],
    ['websocket-only', { transports: ['websocket'], session: false }],
    ['polling-then-upgrade', { transports: ['polling', 'websocket'], session: true }],
];

type Served = Closable & { url: string; requests: () => string[] };

const SERVERS: [SocketIoVersion, () => Promise<Served>][] = [
    ['v4', () => startSocketIoServer()],
    ['v2', () => startSocketIoV2Server()],
];

const bench = socketIoDialBench();

/** The first greeting, the polls after it and the upgrade: each carries the query, and once. */
async function expectWrittenEverywhere(
    server: Served,
    { transports, session }: { transports: string[]; session: boolean },
): Promise<void> {
    await vi.waitFor(() => {
        expect(transportsOf(server.requests())).toEqual(transports);
        expect(server.requests().some((request) => request.includes('&sid='))).toBe(session);
    });

    for (const request of server.requests()) {
        expect(request).toContain(`/socket.io/?${WRITTEN}&`);
        expect(new URL(request, 'http://server').searchParams.getAll('a')).toEqual(['1', '2']);
    }
}

afterEach(bench.clear);

describe.each(SERVERS)('the query of a Socket.IO %s address (query-agent-of)', (version, start) => {
    it.each(WAYS)('arrives as written, dialled %s', async (engineTransport, way) => {
        const server = await bench.started(start());

        await bench.joined(`${server.url}?${WRITTEN}`, { version, engineTransport });

        await expectWrittenEverywhere(server, way);
    });

    it.each(WAYS)(
        'arrives as written through a proxy, dialled %s',
        async (engineTransport, way) => {
            const server = await bench.started(start());
            const proxy = await bench.started(startTunnelProxy());

            await bench.joined(`${server.url}?${WRITTEN}`, {
                version,
                engineTransport,
                proxy: { url: proxy.url },
            });

            await expectWrittenEverywhere(server, way);
            expect(proxy.targets).toContain(new URL(server.url).host);
        },
    );

    /** Those three are the protocol's: one written under the same name would replace it. */
    it('leaves behind what the protocol writes for itself, and keeps a plus', async () => {
        const server = await bench.started(start());

        await bench.joined(`${server.url}?EIO=9&q=1+2&transport=smoke&%73id=mine&$&`, {
            version,
            engineTransport: 'websocket-only',
        });

        expect(server.requests()[0]).toMatch(/^\/socket\.io\/\?q=1\+2&\$&(?:EIO|transport)=/u);
    });
});
