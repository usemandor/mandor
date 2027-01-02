import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
    closeRepo,
    openRepo,
    redactingIpc,
    silentNotices,
    spyIpc,
    type IpcSpy,
} from '../../src/testing/handler-harness.js';
import { CHANNELS } from '@mandor/ipc';
import { createWorkspace, readGrpcDefinition, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { registerGrpcDefinitionHandlers } from '../../src/grpc/grpc-definition.handlers.js';

const ECHO = `syntax = "proto3";
package demo.v1;
message Ping { string text = 1; }
service Echo { rpc Send(Ping) returns (Ping); }
`;

const ADD = { workspaceId: 'payments', from: 'files' };

let root: string;
let chosen: string[] | null;
let ipc: IpcSpy;
let dispose: () => void;

async function pick(name: string, text: string): Promise<string> {
    const file = join(root, 'picked', name);

    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, text);

    return file;
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-grpc-handlers-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'sync' });
    openRepo(root);
    chosen = [await pick('echo.proto', ECHO)];
    ipc = spyIpc();
    dispose = registerGrpcDefinitionHandlers(redactingIpc(ipc), {
        notices: silentNotices(),
        logger: { log: () => undefined, flush: () => Promise.resolve() },
        choose: () => Promise.resolve(chosen),
    });
});

afterEach(async () => {
    dispose();
    closeRepo();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/** Keeps the chosen files as a new definition and answers the id it was given. */
async function add(): Promise<string> {
    const added = (await ipc.call(CHANNELS.grpcDefinitionAdd, ADD)) as {
        ok: true;
        value: { id: string };
    };

    return added.value.id;
}

describe('the channels of the gRPC definitions', () => {
    it('keeps the chosen files under the name of their package, and lists them', async () => {
        const id = await add();
        const listed = await ipc.call(CHANNELS.grpcDefinitionList, { workspaceId: 'payments' });

        expect(listed).toEqual({ ok: true, value: [{ id, name: 'demo.v1' }] });
    });

    it('keeps nothing when nothing is chosen', async () => {
        chosen = null;

        const added = await ipc.call(CHANNELS.grpcDefinitionAdd, ADD);

        expect(added).toEqual({ ok: true, value: null });
    });

    it('says which file and line does not read', async () => {
        chosen = [await pick('broken.proto', 'syntax = "proto3";\nmessage {')];

        const added = await ipc.call(CHANNELS.grpcDefinitionAdd, ADD);

        expect(added).toMatchObject({
            ok: false,
            error: {
                code: 'grpc-contract',
                answer: expect.stringContaining('broken.proto, line 2') as string,
            },
        });
    });

    it('keeps the last good texts when reading them again fails', async () => {
        const id = await add();

        chosen = [await pick('echo.proto', 'message {')];

        const again = await ipc.call(CHANNELS.grpcDefinitionAdd, { ...ADD, replaceId: id });
        const kept = await readGrpcDefinition(root, 'payments', id);

        expect(again).toMatchObject({ ok: false });
        expect(kept.files).toEqual([{ path: 'echo.proto', text: ECHO }]);
    });

    it('takes the new texts into the same definition, under the name it was given', async () => {
        const id = await add();

        await ipc.call(CHANNELS.grpcDefinitionRename, {
            workspaceId: 'payments',
            id,
            name: 'Echo',
        });
        chosen = [await pick('echo.proto', `${ECHO}message Pong {}\n`)];
        await ipc.call(CHANNELS.grpcDefinitionAdd, { ...ADD, replaceId: id });

        const kept = await readGrpcDefinition(root, 'payments', id);

        expect(kept.name).toBe('Echo');
        expect(kept.files[0]?.text).toContain('message Pong');
    });

    it('deletes a definition, and answers that one that is gone is missing', async () => {
        const gone = { workspaceId: 'payments', id: await add() };

        expect(await ipc.call(CHANNELS.grpcDefinitionDelete, gone)).toMatchObject({ ok: true });
        expect(await ipc.call(CHANNELS.grpcDefinitionDelete, gone)).toMatchObject({
            ok: false,
            error: { code: 'grpc-definition-missing' },
        });
    });

    it('removes its four channels', () => {
        dispose();

        expect(ipc.registered()).toEqual([]);
    });
});
