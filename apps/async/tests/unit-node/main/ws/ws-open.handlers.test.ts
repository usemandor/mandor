import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CHANNELS, type Empty, type Result } from '@mandor/ipc';
import { createEnvironment } from '@mandor/schema';
import {
    createWorkspace,
    writeRepoTree,
    writeActiveEnvironments,
    writeEnvironment,
} from '@mandor/store-fs';
import { assertSocketUrl } from '@mandor/transport-async';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    closeRepo,
    type IpcSpy,
    openRepo,
    spyIpc,
    spyWindow,
    type WindowSpy,
} from '@mandor/host/testing';
import type { SocketManager, SocketManagerEvents } from '../../../../src/main/ws/socket-manager.js';
import type { SocketOpenRequest } from '@mandor/runner';
import { registerWsHandlers } from '../../../../src/main/ws/ws.handlers.js';
import { idleCalls } from './support/idle-calls.js';

let ipc: IpcSpy;
let window: WindowSpy;
let events: SocketManagerEvents;
let dispose: () => void;
let asserted: string[];
let opened: SocketOpenRequest[];
let closed: string[];
let root: string;

function openRequest() {
    return {
        transport: 'websocket',
        connectionId: 'echo',
        workspaceId: 'payments',
        environmentId: 'local',
        template: {
            url: 'wss://{{host}}/socket',
            headers: { 'x-target': '{{host}}' },
        },
    };
}

function manager(): SocketManager {
    return {
        close: ({ connectionId }) => {
            closed.push(connectionId);

            return Promise.resolve();
        },
        disposeAll: () => undefined,
        open: (request) => {
            opened.push(request);

            return Promise.resolve();
        },
        retryNow: () => Promise.resolve(),
        checkLines: () => undefined,
        startOperation: () => Promise.resolve(undefined),
        subscribe: () => Promise.resolve(),
        unsubscribe: () => Promise.resolve(),
        rememberSubscription: () => undefined,
        acknowledge: () => Promise.resolve({ confirmed: true }),
        calls: idleCalls(),
        stopOperation: () => Promise.resolve(),
        send: () => Promise.resolve(),
    };
}

function call(payload: unknown): Promise<Result<Empty>> {
    return ipc.call(CHANNELS.wsOpen, payload) as Promise<Result<Empty>>;
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-ws-open-'));
    ipc = spyIpc();
    window = spyWindow();
    asserted = [];
    opened = [];
    closed = [];
    dispose = registerWsHandlers(ipc, {
        window,
        readSecret: () => Promise.resolve(null),
        networkFor: () => Promise.resolve({ tls: {} }),
        assertUrl: (transport, value) => {
            asserted.push(value);

            return assertSocketUrl(transport, value);
        },
        createManager: (given) => {
            events = given;

            return manager();
        },
    });
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [{ name: 'host', value: 'echo.example', enabled: true, secret: false }],
        }),
    );
    await writeActiveEnvironments(root, { payments: 'local' });
    openRepo(root);
});

afterEach(async () => {
    dispose();
    closeRepo();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('opening a socket from the renderer', () => {
    it('resolves the template in main and hands only output to the port', async () => {
        await expect(call(openRequest())).resolves.toEqual({ ok: true, value: {} });
        expect(opened).toEqual([
            {
                transport: 'websocket',
                connectionId: 'echo',
                url: 'wss://echo.example/socket',
                headers: { 'x-target': 'echo.example' },
                renew: expect.any(Function) as unknown,
            },
        ]);
        expect(asserted).toEqual(['wss://echo.example/socket']);
    });

    it('refuses authority injection after interpolation without reaching the port', async () => {
        await writeEnvironment(
            root,
            'payments',
            createEnvironment({
                id: 'unsafe',
                name: 'Unsafe',
                variables: [
                    {
                        name: 'host',
                        value: 'evil.example/@real.example',
                        enabled: true,
                        secret: false,
                    },
                ],
            }),
        );

        await expect(call({ ...openRequest(), environmentId: 'unsafe' })).resolves.toMatchObject({
            ok: false,
            error: { code: 'ws-open-failed' },
        });
        expect(opened).toEqual([]);
    });

    it.each([
        ['websocket', 'http://echo.example/socket'],
        ['socketio', 'ws://echo.example'],
        ['graphql', 'https://echo.example/graphql'],
        ['websocket', 'file:///echo.sock'],
    ])('refuses a %s connection at %s with the schemes it takes', async (transport, url) => {
        await expect(
            call({ ...openRequest(), transport, template: { url } }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'ws-url-scheme' } });
        expect(opened).toEqual([]);
    });

    it('refuses an address with the right scheme that does not read as a url, as one to fix', async () => {
        await expect(
            call({
                ...openRequest(),
                transport: 'websocket',
                template: { url: 'ws://echo example' },
            }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'ws-url-invalid' } });
        expect(opened).toEqual([]);
    });

    it('refuses an address that forgot its scheme as one of the wrong scheme, even when it does not read as a url', async () => {
        await expect(
            call({
                ...openRequest(),
                transport: 'websocket',
                template: { url: 'example.com/socket' },
            }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'ws-url-scheme' } });
        expect(opened).toEqual([]);
    });

    it('carries activity with the environment used to resolve it', async () => {
        await call(openRequest());
        events.onActivity({
            connectionId: 'echo',
            records: [{ direction: 'out', data: 'hola', at: 1 }],
        });

        expect(window.sent[0]?.[1]).toMatchObject({
            environmentId: 'local',
            records: [{ at: 1 }],
        });
    });
});

/** The page that comes after a reload knows of no socket, so nobody could ever close this one. */
describe('a page that reloads with a socket open', () => {
    it('closes what that page had opened', async () => {
        const sender = new EventEmitter();

        await ipc.call(CHANNELS.wsOpen, openRequest(), { sender });
        sender.emit('did-navigate');

        expect(closed).toEqual(['echo']);
    });
});
