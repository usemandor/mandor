import { once } from 'node:events';
import { connect } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { attemptSession } from '../../src/mqtt/mqtt-attempt.js';
import { startSilentServer } from '../support/network-servers.js';

const closers: (() => unknown)[] = [];

async function attempting(signal: AbortSignal) {
    const server = await startSilentServer();

    closers.push(() => server.close());

    const session = attemptSession({
        url: new URL(`mqtt://127.0.0.1:${String(server.port)}`),
        options: {},
        waitMs: 1_000,
        signal,
        onFailure: () => undefined,
    });

    return { server, session };
}

afterEach(async () => {
    for (const close of closers.splice(0)) {
        await close();
    }
});

describe('an attempt at a broker', () => {
    it('dials nothing once it was given up', async () => {
        const abort = new AbortController();

        abort.abort();

        const { server, session } = await attempting(abort.signal);

        await expect(session).resolves.toBeUndefined();

        // A dial of our own, behind: had the attempt dialed, the server would have counted two.
        const marker = connect(server.port, '127.0.0.1');

        closers.push(() => marker.destroy());
        await once(marker, 'connect');
        await expect.poll(() => server.reached()).toBe(1);
    });

    it('readies a session over the line, with nothing said yet', async () => {
        const { session } = await attempting(new AbortController().signal);
        const ready = await session;

        expect(ready).toMatchObject({ version5: true, client: { connected: false } });
        ready?.line.destroy();
    });
});
