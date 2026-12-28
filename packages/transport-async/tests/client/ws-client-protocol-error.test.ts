import { afterEach, describe, expect, it, vi } from 'vitest';

import { socketFailureReasonOf } from '../../src/client/socket-failure-reason.js';
import { startRawWsServer, type RawWsServer } from '../support/raw-ws-server.js';
import { watchWsClient } from '../support/ws-client-watch.js';

describe('a frame that breaks the websocket protocol', () => {
    let server: RawWsServer | undefined;

    afterEach(async () => {
        await server?.close();
        server = undefined;
    });

    it.each([
        ['text that is not UTF-8', [0x81, 0x02, 0xc3, 0x28], /invalid UTF-8/iu],
        ['a masked frame from the server', [0x81, 0x81, 0, 0, 0, 0, 0x61], /MASK/u],
        ['a reserved opcode', [0x83, 0x00], /opcode/iu],
    ])('says why the line ended on %s', async (_case, bytes, said) => {
        server = await startRawWsServer();
        const watched = watchWsClient(server.url);

        watched.client.open();
        await watched.opened;
        server.write(Buffer.from(bytes));
        await watched.closed;

        await vi.waitFor(() => {
            expect(watched.errors).toHaveLength(1);
        });
        expect(watched.errors[0]?.message).toMatch(said);
        expect(socketFailureReasonOf(watched.errors[0])).toBe('protocol');
    });
});
