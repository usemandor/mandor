import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { WsOpenRequest } from '@mandor/ipc';
import { createEnvironment } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { beforeConnectEntries, scriptsBeforeConnect } from '../../src/socket/before-connect.js';

import { approvedScripts } from '../support/approved-scripts.js';

let root: string;

function place() {
    return { root, repo: 'local', readSecret: () => Promise.resolve(null) };
}

function input(source?: string, changes: Partial<WsOpenRequest> = {}): WsOpenRequest {
    return {
        transport: 'websocket',
        connectionId: 'echo',
        workspaceId: 'payments',
        environmentId: null,
        template: { url: 'wss://echo.example/socket', headers: { 'X-Mine': '1' } },
        ...(source === undefined ? {} : { scripts: { onBeforeConnect: { source } } }),
        ...changes,
    };
}

function run(open: WsOpenRequest, deps = approvedScripts()) {
    return scriptsBeforeConnect(deps, place(), open, new AbortController().signal);
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-connection-scripts-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the scripts a connection runs before it opens', () => {
    it('runs the script of onBeforeConnect, at the level of the connection', () => {
        expect(beforeConnectEntries(input('mandor.variables.set("a", "1");'))).toEqual([
            {
                level: 'connection',
                name: 'echo',
                event: 'onBeforeConnect',
                source: 'mandor.variables.set("a", "1");',
                enabled: undefined,
            },
        ]);
    });

    it('runs none for a connection without script, or an open that skips them', () => {
        expect(beforeConnectEntries(input())).toEqual([]);
        expect(beforeConnectEntries(input('throw 1;', { skipScripts: true }))).toEqual([]);
    });
});

describe('the guard an open resolves with', () => {
    it('carries the handshake as the script left it, and as the window sent it', async () => {
        const before = await run(input('mandor.request.headers.set("X-Run", "1");'));

        expect(before.ran).toBe(true);
        expect(before.result).toMatchObject({
            ok: true,
            value: {
                base: { headers: { 'X-Mine': '1' } },
                applied: { template: { headers: { 'X-Mine': '1', 'x-run': '1' } } },
            },
        });
    });

    it('carries what scripts set in the place of the connection', async () => {
        const before = await run(input('mandor.variables.set("ticket", "tk-1");'));

        expect(before.result).toMatchObject({ ok: true, value: { script: { ticket: 'tk-1' } } });
    });

    /** The environment declares it, and the file stays as it was: the value is of this machine. */
    it('carries a value set over the one of the environment, and leaves the file alone', async () => {
        const file = join(root, 'workspaces', 'payments', 'environments', 'qa.yaml');

        await writeEnvironment(
            root,
            'payments',
            createEnvironment({
                id: 'qa',
                name: 'QA',
                variables: [{ name: 'ticket', value: 'old', enabled: true, secret: false }],
            }),
        );

        const written = await readFile(file, 'utf8');
        const before = await run(
            input('mandor.variables.set("ticket", "tk-2");', { environmentId: 'qa' }),
        );

        expect(before.result).toMatchObject({ ok: true, value: { script: { ticket: 'tk-2' } } });
        await expect(readFile(file, 'utf8')).resolves.toBe(written);
    });

    it('signs with the values of the send', async () => {
        const source =
            "mandor.variables.set('ticket', 'tk-3'); mandor.variables.set('sig', mandor.crypto.hash('sha256', '{{ticket}}').hex);";
        const before = await run(input(source));
        const sig = createHash('sha256').update('tk-3').digest('hex');

        expect(before.result).toMatchObject({ ok: true, value: { script: { sig } } });
    });

    it('says in the console that the socket will not reconnect on its own', async () => {
        const before = await run(input('mandor.variables.set("a", "1");'));

        expect(before.output?.logs.at(-1)).toEqual({ level: 'warn', notice: 'no-reconnect' });
    });

    it('lets an open with nothing to run go untouched, and adds no line', async () => {
        const before = await run(input());

        expect(before).toMatchObject({ output: undefined, ran: false });
        expect(before.result).toMatchObject({ ok: true, value: { applied: { wroteHost: false } } });
    });

    it('runs nothing for a script switched off, and says nothing of reconnecting', async () => {
        const before = await run(
            input(undefined, {
                scripts: { onBeforeConnect: { source: 'throw 1;', enabled: false } },
            }),
        );

        expect(before.ran).toBe(false);
        expect(before.result.ok).toBe(true);
        expect(before.output?.logs ?? []).toEqual([]);
    });

    it('refuses the open when the script fails, naming the connection', async () => {
        const before = await run(input('throw new Error("no ticket");'));

        expect(before.result).toMatchObject({
            ok: false,
            error: {
                code: 'script-failed',
                message: expect.stringContaining('connection echo') as unknown,
            },
        });
    });

    /** A cancel cuts the script that runs: the refusal names it, as any end of a script does. */
    it('ends the open as a cancel when it was stopped', async () => {
        const controller = new AbortController();

        controller.abort('closed');

        const before = await scriptsBeforeConnect(
            approvedScripts(),
            place(),
            input('mandor.variables.set("a", "1");'),
            controller.signal,
        );

        expect(before.result).toMatchObject({
            ok: false,
            error: { code: 'ws-open-cancelled', message: 'connection echo: The run was cancelled' },
        });
    });
});
