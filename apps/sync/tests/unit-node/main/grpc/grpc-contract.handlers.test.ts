import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { closeRepo, openRepo, redactingIpc, spyIpc, type IpcSpy } from '@mandor/host/testing';
import { CHANNELS } from '@mandor/ipc';
import { createScriptVariables } from '@mandor/runner';
import { createSendableItem } from '@mandor/schema';
import { createWorkspace, writeGrpcDefinition, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { registerGrpcContractHandlers } from '../../../../src/main/grpc/grpc-contract.handlers.js';
import { testDialing } from '../request/support/test-dialing.js';

const ECHO = `syntax = "proto3";
package demo;
message Ping { string text = 1; }
service Echo { rpc Send(Ping) returns (stream Ping); }
`;

let root: string;
let ipc: IpcSpy;
let dispose: () => void;
let definition: string;

function asked(url: string, grpc: { method: string; message: string; definition?: string }) {
    return {
        workspaceId: 'payments',
        itemPath: 'api/echo',
        environmentId: null,
        request: { ...createSendableItem({ kind: 'grpc', name: 'Echo' }), url, grpc },
    };
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-grpc-contract-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'sync' });
    const files = [{ path: 'echo.proto', text: ECHO }];

    definition = (await writeGrpcDefinition(root, 'payments', { name: 'demo', files })).id;
    openRepo(root);
    ipc = spyIpc();
    dispose = registerGrpcContractHandlers(redactingIpc(ipc), {
        ...testDialing(),
        scriptVariables: createScriptVariables(),
    });
});

afterEach(async () => {
    dispose();
    closeRepo();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the channel of the contract of a request', () => {
    it('reads a definition without asking any server, whatever the url and the message hold', async () => {
        const answered = await ipc.call(
            CHANNELS.grpcContract,
            asked('{{nowhere}}', { method: '', message: '{{nothing}}', definition }),
        );

        expect(answered).toMatchObject({
            ok: true,
            value: {
                services: [
                    { name: 'demo.Echo', methods: [{ path: 'demo.Echo/Send', kind: 'server' }] },
                ],
                missing: [],
            },
        });
    });

    it('says a definition that is gone is missing', async () => {
        const answered = await ipc.call(
            CHANNELS.grpcContract,
            asked('localhost:1', { method: '', message: '', definition: 'gone' }),
        );

        expect(answered).toMatchObject({ ok: false, error: { code: 'grpc-definition-missing' } });
    });

    it('says a server that does not answer could not be reached', async () => {
        const answered = await ipc.call(
            CHANNELS.grpcContract,
            asked('127.0.0.1:1', { method: '', message: '' }),
        );

        expect(answered).toMatchObject({ ok: false, error: { code: 'request-unreachable' } });
    });

    it('removes its channel', () => {
        dispose();

        expect(ipc.registered()).toEqual([]);
    });
});
