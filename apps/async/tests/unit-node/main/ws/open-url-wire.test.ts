import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createWorkspace, writeRepoTree } from '@mandor/store-fs';
import { assertSocketUrl, ConnectionManager } from '@mandor/transport-async';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { memoryTokenStore, resolveWsOpen } from '@mandor/runner';

const OAUTH = { store: memoryTokenStore() };

// The url of a connection as the server reads it, with its encoding on and off.

let root: string;
let server: TargetServer;
let manager: ConnectionManager;

type TargetServer = { url: string; target(): string; close(): Promise<void> };

/** Notes the path and query of an upgrade and drops the socket: the url is all that is read. */
async function startTargetServer(): Promise<TargetServer> {
    let target = '';
    const listening = createServer();

    listening.on('upgrade', (request, socket) => {
        target = request.url ?? '';
        socket.destroy();
    });
    await new Promise<void>((resolve) => listening.listen(0, '127.0.0.1', resolve));

    return {
        url: `ws://127.0.0.1:${String((listening.address() as AddressInfo).port)}`,
        target: () => target,
        close: () =>
            new Promise((resolve) => {
                listening.close(() => {
                    resolve();
                });
            }),
    };
}

/** The address of the server as each transport takes it: socket.io is dialled over http. */
function addressOf(transport: 'websocket' | 'socketio'): string {
    return { websocket: server.url, socketio: server.url.replace(/^ws:/, 'http:') }[transport];
}

/** The open of the connection of the params, as main hands it to the transport. */
async function handedOf(transport: 'websocket' | 'socketio', encodeUrl: boolean | undefined) {
    const { request } = await resolveWsOpen(
        { root, repo: 'local', readSecret: () => Promise.resolve(null) },
        {
            transport,
            connectionId: 'echo',
            workspaceId: 'payments',
            environmentId: null,
            template: {
                url: `${addressOf(transport)}/socket?bar=a%20b`,
                headers: {},
                params: [{ key: 'q', value: 'x;y[1]&z=2 %41', enabled: true }],
            },
            ...(encodeUrl === undefined ? {} : { encodeUrl }),
        },
        {
            assertUrl: assertSocketUrl,
            networkFor: () => Promise.resolve({ tls: {} }),
            oauth: OAUTH,
        },
    );

    return request;
}

/** Dials the websocket against the server and answers the target it read. */
async function targetOf(encodeUrl: boolean | undefined): Promise<string> {
    await expect(manager.open(await handedOf('websocket', encodeUrl))).rejects.toThrow();

    return server.target();
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-open-url-wire-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    server = await startTargetServer();
    manager = new ConnectionManager({ onActivity: () => undefined, onState: () => undefined });
});

afterEach(async () => {
    manager.disposeAll();
    await server.close();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the url a connection dials', () => {
    it('encodes the params unless told otherwise', async () => {
        expect(await targetOf(undefined)).toBe('/socket?bar=a%20b&q=x%3By%5B1%5D%26z=2%20%41');
    });

    it('sends the params as typed with encoding off', async () => {
        expect(await targetOf(false)).toBe('/socket?bar=a%20b&q=x;y[1]&z=2%20%41');
    });

    it('hands a socket.io the url written by the same setting', async () => {
        const { url } = await handedOf('socketio', false);

        expect(url).toBe(`${addressOf('socketio')}/socket?bar=a%20b&q=x;y[1]&z=2%20%41`);
    });
});
