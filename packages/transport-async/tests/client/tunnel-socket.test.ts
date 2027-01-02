import type { Socket } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { proxyAgentOf } from '../../src/client/proxy-agent-of.js';
import { tunnelSocket } from '../../src/client/tunnel-socket.js';
import {
    startTlsEchoServer,
    startTunnelProxy,
    TLS,
    type Closable,
} from '../support/network-servers.js';

const servers: Closable[] = [];

afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.close()));
});

describe('the socket through a proxy', () => {
    it('is taken before its handshake ends, and answered once secure', async () => {
        const server = await startTlsEchoServer();
        const proxy = await startTunnelProxy();
        const port = Number(new URL(server.url).port);
        const adopted: Socket[] = [];
        const attempt = new AbortController();

        servers.push(server, proxy);

        const agent = proxyAgentOf({ url: proxy.url }, attempt.signal);

        if (agent === undefined) {
            throw new Error('a proxy gives an agent');
        }

        const socket = await tunnelSocket(
            agent,
            { host: '127.0.0.1', port, secureEndpoint: true, ca: TLS.cert },
            (taken) => adopted.push(taken),
        );

        expect(adopted).toEqual([socket]);
        expect(proxy.targets).toEqual([`127.0.0.1:${String(port)}`]);
        socket.destroy();
    });
});
