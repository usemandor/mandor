import { describe, expect, it } from 'vitest';

import { sendOverSocket } from '../../../../src/main/ws/send-over-socket.js';
import type { SocketManager } from '../../../../src/main/ws/socket-manager.js';

function deps(sent: unknown[]) {
    const manager: SocketManager = {
        close: () => Promise.resolve(),
        disposeAll: () => undefined,
        open: () => Promise.resolve(),
        retryNow: () => Promise.resolve(),
        checkLines: () => undefined,
        send: (request) => {
            sent.push(request);

            return Promise.resolve();
        },
        startOperation: () => Promise.resolve(undefined),
        stopOperation: () => Promise.resolve(),
    };

    return {
        manager,
        opened: new Map(),
        readSecret: () => Promise.resolve(null),
        scriptVariables: undefined,
    };
}

describe('sending one frame over a socket main holds', () => {
    it('refuses a request off the contract and sends nothing', async () => {
        const sent: unknown[] = [];

        await expect(sendOverSocket(deps(sent), {})).resolves.toMatchObject({
            ok: false,
            error: { code: 'bad-request' },
        });
        expect(sent).toEqual([]);
    });
});
