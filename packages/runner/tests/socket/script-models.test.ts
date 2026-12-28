// The models a script of a socket checks an answer against.
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createModel, createWorkspace, writeModel, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { scriptsBeforeConnect } from '../../src/socket/before-connect.js';
import { newSendRate, runConnectionEvent } from '../../src/socket/connection-scripts.js';
import type { OpenedSocket } from '../../src/socket/opened-socket.js';

import { approvedScripts } from '../support/approved-scripts.js';

let root: string;
let server: Server;

function place() {
    return { root, repo: 'local', readSecret: () => Promise.resolve(null) };
}

/** A script that asks the server and holds what it answers against the model `Hero`. */
function checking(): string {
    const { port } = server.address() as AddressInfo;

    return `const answer = await mandor.sendRequest({ url: "http://127.0.0.1:${String(port)}" });
        answer.to.have.jsonSchema({ $ref: "Hero" });`;
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-script-models-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    await createModel(root, 'payments', {
        name: 'Hero',
        schema: '{"type":"object","required":["rank"]}',
    });
    server = createServer((_request, response) => {
        response.setHeader('content-type', 'application/json');
        response.end('{}');
    });
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
});

afterEach(async () => {
    server.close();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('a script of a socket that calls a model', () => {
    it('is checked against it before the connection opens', async () => {
        const before = await scriptsBeforeConnect(
            approvedScripts(),
            place(),
            {
                transport: 'websocket',
                connectionId: 'echo',
                workspaceId: 'payments',
                environmentId: null,
                template: { url: 'wss://echo.example/socket', headers: {} },
                scripts: { onBeforeConnect: { source: checking() } },
            },
            new AbortController().signal,
        );

        expect(before.output?.error?.message).toContain('rank');
    });

    it('is checked against it once the connection is open', async () => {
        const socket: OpenedSocket = {
            environmentId: null,
            transport: 'websocket',
            workspaceId: 'payments',
            scripts: { onConnect: { source: checking() } },
            secretsOff: null,
            place: place(),
        };
        const note = await runConnectionEvent(
            {
                ...approvedScripts(),
                opened: new Map([['echo', socket]]),
                send: () => Promise.resolve(),
            },
            {
                connectionId: 'echo',
                socket,
                event: 'onConnect',
                rate: newSendRate(),
                signal: new AbortController().signal,
            },
        );

        expect(note?.error?.message).toContain('rank');
    });

    it('judges every run of a socket by the models of its first one', async () => {
        const socket: OpenedSocket = {
            environmentId: null,
            transport: 'websocket',
            workspaceId: 'payments',
            scripts: { onConnect: { source: checking() } },
            secretsOff: null,
            place: place(),
        };
        const run = () =>
            runConnectionEvent(
                {
                    ...approvedScripts(),
                    opened: new Map([['echo', socket]]),
                    send: () => Promise.resolve(),
                },
                {
                    connectionId: 'echo',
                    socket,
                    event: 'onConnect',
                    rate: newSendRate(),
                    signal: new AbortController().signal,
                },
            );

        await run();
        await writeModel(root, 'payments', 'Hero', { schema: '{}' });

        expect((await run())?.error?.message).toContain('rank');
    });
});
