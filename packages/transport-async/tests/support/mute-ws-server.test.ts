import { connect, type Socket } from 'node:net';
import { describe, expect, it } from 'vitest';

import { startMuteWsServer } from './mute-ws-server.js';

const UPGRADE = [
    'GET / HTTP/1.1',
    'Host: localhost',
    'Upgrade: websocket',
    'Connection: Upgrade',
    'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
    'Sec-WebSocket-Version: 13',
    '',
    '',
].join('\r\n');

/** A line the server has answered. */
function upgraded(url: string): Promise<Socket> {
    return new Promise((resolve, reject) => {
        const line = connect(Number(new URL(url).port), '127.0.0.1', () => {
            line.write(UPGRADE);
        });

        line.once('error', reject);
        line.once('data', () => {
            resolve(line);
        });
    });
}

describe('the server that hears nothing', () => {
    /** A client that drops the line with the answer unread resets it instead of ending it. */
    it('outlives a client that resets its line', async () => {
        const server = await startMuteWsServer();

        (await upgraded(server.url)).resetAndDestroy();

        const second = await upgraded(server.url);

        expect(second.destroyed).toBe(false);
        second.destroy();
        await server.close();
    });
});
