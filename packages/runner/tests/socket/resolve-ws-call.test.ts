import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createEnvironment } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveWsCall } from '../../src/socket/resolve-ws-call.js';

let root: string;

const MESSAGE = { workspaceId: 'payments', itemPath: null, message: '{"to": "{{who}}"}' };

function place() {
    return { root, repo: 'local', readSecret: () => Promise.resolve('hush') };
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-resolve-ws-call-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [{ name: 'who', value: 'web', enabled: true, secret: false }],
        }),
    );
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('a message of a gRPC call', () => {
    it('resolves against the environment its connection opened with', async () => {
        const socket = { environmentId: 'local', secretsOff: null };

        expect(await resolveWsCall(place(), MESSAGE, socket)).toEqual({
            message: '{"to": "web"}',
        });
    });

    it('leaves a name nobody defined as it is written', async () => {
        const socket = { environmentId: null, secretsOff: null };

        expect(await resolveWsCall(place(), MESSAGE, socket)).toEqual({
            message: '{"to": "{{who}}"}',
        });
    });
});
