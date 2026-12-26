import { createServer, type Server } from 'node:http';

import { afterEach, describe, expect, it } from 'vitest';

import { listenOnLoopback } from '../../../src/auth/oauth/listen-on-loopback.js';

const servers: Server[] = [];

function aServer(): Server {
    const server = createServer();

    servers.push(server);

    return server;
}

afterEach(() => {
    for (const server of servers.splice(0)) {
        server.close();
    }
});

describe('listening on loopback (listenOnLoopback)', () => {
    it('answers the port the system picked', async () => {
        await expect(listenOnLoopback(aServer(), 0)).resolves.toBeGreaterThan(0);
    });

    /** What an attempt just cut leaves behind while another process is being born. */
    it('waits for a port that is on its way back', async () => {
        const before = aServer();
        const port = await listenOnLoopback(before, 0);
        const next = aServer();
        const refused = new Promise((resolve) => {
            next.once('error', resolve);
        });
        const listening = listenOnLoopback(next, port);

        await refused;
        before.close();

        await expect(listening).resolves.toBe(port);
        expect(next.listening).toBe(true);
    });

    it('names the port that stays taken', async () => {
        const port = await listenOnLoopback(aServer(), 0);

        await expect(listenOnLoopback(aServer(), port)).rejects.toMatchObject({
            code: 'auth-token-failed',
            message: expect.stringContaining(String(port)) as string,
        });
    });
});
