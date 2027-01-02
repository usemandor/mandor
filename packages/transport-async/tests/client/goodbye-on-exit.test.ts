import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { describe, expect, it } from 'vitest';

import { startGoodbyeServer } from '../support/goodbye-server.js';
import { waitFor } from '../support/wait-for.js';

const LEAVE = fileURLToPath(new URL('../support/leave-and-exit.mjs', import.meta.url));

/** Closing the app lets go of every connection and ends the process in the same breath. */
describe('letting go of open connections as the process ends', () => {
    it('says goodbye to each server with what its protocol has', async () => {
        const server = await startGoodbyeServer();

        try {
            await promisify(execFile)(process.execPath, [
                LEAVE,
                String(server.port),
                String(server.tcpPort),
            ]);

            await waitFor(() => {
                expect(server.heard()).toEqual({
                    '/ws': ['close 1001'],
                    '/graphql-transport-ws': ['connection_init', 'close 1001'],
                    '/graphql-ws': ['connection_init', 'connection_terminate', 'close 1001'],
                    '/stomp': ['CONNECT', 'DISCONNECT', 'close 1001'],
                    tcp: ['CONNECT', 'DISCONNECT', 'gone'],
                    socketio: ['client namespace disconnect'],
                });
            });
        } finally {
            await server.close();
        }
    }, 60_000);
});
