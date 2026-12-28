import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

import { CHANNELS } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocketServer } from 'ws';

import { SECRET, type ScriptSockets, startScriptSockets } from './support/script-sockets.js';

type Received = { isBinary: boolean; bytes: number[] };

let server: WebSocketServer;
let received: Received[];
let sockets: ScriptSockets;

beforeEach(async () => {
    received = [];
    server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    server.on('connection', (socket) => {
        socket.on('message', (data: Buffer, isBinary: boolean) => {
            received.push({ isBinary, bytes: [...data] });
        });
    });
    await once(server, 'listening');
    sockets = await startScriptSockets();

    const { port } = server.address() as AddressInfo;

    await sockets.open({
        transport: 'websocket',
        template: { url: `ws://127.0.0.1:${String(port)}`, headers: {}, params: [] },
    });
});

afterEach(async () => {
    await sockets.stop();

    for (const client of server.clients) {
        client.terminate();
    }

    server.close();
});

function send(template: string, binary?: 'text' | 'base64' | 'hex') {
    return sockets.ipc.call(CHANNELS.wsSend, {
        connectionId: 'echo',
        workspaceId: 'payments',
        template,
        origin: null,
        itemPath: null,
        ...(binary === undefined ? {} : { binary }),
    });
}

async function arrived(count: number): Promise<Received[]> {
    await vi.waitFor(() => {
        expect(received).toHaveLength(count);
    });

    return received;
}

describe('a binary message on a WebSocket', () => {
    it('leaves as a binary frame of the bytes its encoding says', async () => {
        await send('añ', 'text');
        await send('AAH/', 'base64');
        await send('00 01 ff', 'hex');

        await expect(arrived(3)).resolves.toEqual([
            { isBinary: true, bytes: [97, 195, 177] },
            { isBinary: true, bytes: [0, 1, 255] },
            { isBinary: true, bytes: [0, 1, 255] },
        ]);
    });

    it('leaves a message with no encoding as the text frame it was', async () => {
        await send('hola');

        await expect(arrived(1)).resolves.toEqual([
            { isBinary: false, bytes: [104, 111, 108, 97] },
        ]);
    });

    it('sends nothing it cannot read, and says why', async () => {
        const sent = await send('zz', 'hex');

        expect(sent).toMatchObject({ ok: false, error: { code: 'ws-payload-unreadable' } });

        await send('marcador');
        await expect(arrived(1)).resolves.toMatchObject([{ isBinary: false }]);
    });

    it('resolves the variables first, and the window never reads a secret in the bytes', async () => {
        await send('{{token}}', 'text');

        await expect(arrived(1)).resolves.toEqual([
            { isBinary: true, bytes: [...Buffer.from(SECRET)] },
        ]);
        await vi.waitFor(() => {
            expect(sockets.frames().filter((frame) => frame.direction === 'out')).toHaveLength(1);
        });

        const [frame] = sockets.frames().filter((each) => each.direction === 'out');

        expect(frame?.binary).toBe(true);
        expect(Buffer.from(frame?.data ?? '', 'base64').toString()).not.toContain(SECRET);
    });
});
