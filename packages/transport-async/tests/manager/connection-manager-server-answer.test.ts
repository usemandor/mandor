// What the manager says of an attempt that ended: `closed-because.ts` and `socket-open-error.ts`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Closable } from '../support/network-servers.js';
import { startRawWsServer } from '../support/raw-ws-server.js';
import { startRefusingServer } from '../support/refusing-server.js';
import { watchManager } from '../support/manager-watch.js';
import { waitFor } from '../support/wait-for.js';

describe('what the server answered, as the manager tells it', () => {
    let watched: ReturnType<typeof watchManager>;
    let server: Closable | undefined;

    beforeEach(() => {
        watched = watchManager({
            reconnect: { baseMs: 60_000, ceilingMs: 60_000, maxAttempts: 2, spread: 0 },
        });
    });

    afterEach(async () => {
        watched.manager.disposeAll();
        await server?.close();
        server = undefined;
    });

    it('carries the answer of a refused handshake on the refusal of the open', async () => {
        const refusing = await startRefusingServer({ status: 401, body: 'token vencido' });

        server = refusing;
        const opened = watched.manager.open({
            connectionId: 'gateway',
            transport: 'websocket',
            url: refusing.wsUrl,
        });

        await expect(opened).rejects.toMatchObject({
            reason: 'rejected',
            answer: expect.stringMatching(/^HTTP 401 [\s\S]*token vencido$/u) as string,
        });
    });

    it('says what broke a live line on the push that follows it', async () => {
        const raw = await startRawWsServer();

        server = raw;
        await watched.manager.open({
            connectionId: 'gateway',
            transport: 'websocket',
            url: raw.url,
        });
        raw.write(Buffer.from([0x81, 0x02, 0xc3, 0x28]));

        await waitFor(() => {
            expect(watched.states.find((push) => push.attempt === 1)).toMatchObject({
                reason: 'protocol',
                answer: expect.stringMatching(/invalid UTF-8/iu) as string,
            });
        });
    });
});
