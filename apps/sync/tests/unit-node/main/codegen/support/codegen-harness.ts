import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
    closeRepo,
    forgetSecrets,
    openRepo,
    redactingIpc,
    spyIpc,
    type IpcSpy,
} from '@mandor/host/testing';
import { CHANNELS, type RequestSendRequest, type Result } from '@mandor/ipc';
import { createScriptVariables } from '@mandor/runner';
import { createEnvironment, createRequestItem, type SnippetTarget } from '@mandor/schema';
import { createWorkspace, writeRepoTree, writeEnvironment } from '@mandor/store-fs';
import { afterEach, beforeEach } from 'vitest';

import { registerCodegenHandlers } from '../../../../../src/main/codegen/codegen.handlers.js';

/** The value of the secret `token`, with a space, a `/` and a `?` to see how it is encoded. */
export const SECRET = 'tok en/42?';

/** The spellings a url can carry the secret in, the one written as it is included. */
export const SPELLINGS = [SECRET, 'tok%20en%2F42%3F', 'tok+en%2F42%3F', 'tok%20en/42?'];

export type CodegenHarness = {
    root: () => string;
    ipc: () => IpcSpy;
    dispose: () => void;
    /** What a script of an earlier send set in the environment of the requests. */
    setByScript: (name: string, value: string) => void;
    /** What this machine keeps for every secret from now on; `null` before it keeps any. */
    keep: (value: string | null) => void;
};

const PLACE = { origin: 'local', workspaceId: 'payments', environmentId: 'local' };

/** A repo with the workspace `payments` and the handlers of codegen registered over it. */
export function useCodegenHarness(): CodegenHarness {
    let root = '';
    let ipc: IpcSpy = spyIpc();
    let dispose = (): void => undefined;
    let scriptVariables = createScriptVariables();
    let kept: string | null = SECRET;

    beforeEach(async () => {
        kept = SECRET;
        root = await mkdtemp(join(tmpdir(), 'mandor-codegen-handlers-'));
        await writeRepoTree(root, 'Demo');
        await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'sync' });
        await writeEnvironment(
            root,
            'payments',
            createEnvironment({
                id: 'local',
                name: 'Local',
                variables: [
                    { name: 'baseUrl', value: 'http://api.test', enabled: true, secret: false },
                    { name: 'token', value: '', enabled: true, secret: true },
                ],
            }),
        );
        openRepo(root);
        ipc = spyIpc();
        scriptVariables = createScriptVariables();
        dispose = registerCodegenHandlers(redactingIpc(ipc), {
            readSecret: () => Promise.resolve(kept),
            scriptVariables,
        });
    });

    afterEach(async () => {
        dispose();
        closeRepo();
        forgetSecrets();
        await rm(root, { recursive: true, maxRetries: 10, force: true });
    });

    return {
        root: () => root,
        ipc: () => ipc,
        dispose: () => {
            dispose();
        },
        setByScript: (name, value) => {
            scriptVariables.apply(PLACE, scriptVariables.generation(PLACE), [{ name, value }]);
        },
        keep: (value) => {
            kept = value;
        },
    };
}

export function line(key: string, value: string) {
    return { key, value, enabled: true };
}

export type RequestParts = Partial<RequestSendRequest['request']>;

export function payload(request: RequestParts, target: SnippetTarget = 'curl') {
    return {
        workspaceId: 'payments',
        itemPath: 'orders/list',
        environmentId: 'local',
        request: { kind: 'request' as const, ...createRequestItem({ name: 'Orders' }), ...request },
        target,
    };
}

/** The snippet of a request, or an error that carries the refusal if there was one. */
export async function codeOf(ipc: IpcSpy, request: RequestParts, target: SnippetTarget) {
    const answer = (await ipc.call(CHANNELS.codegenSnippet, payload(request, target))) as Result<{
        code: string;
        leftOutFile: string | null;
        leftOutAuth: string | null;
    }>;

    if (!answer.ok) {
        throw new Error(JSON.stringify(answer));
    }

    return answer.value;
}
