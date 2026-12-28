import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createEnvironment } from '@mandor/schema';
import {
    createWorkspace,
    writeActiveEnvironments,
    writeEnvironment,
    writeRepoTree,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { PayloadUnreadableError } from '../../src/socket/payload-unreadable-error.js';
import { resolveWsSend } from '../../src/socket/resolve-ws-send.js';

let root: string;

const LOCAL = { environmentId: 'local', secretsOff: null } as const;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-resolve-ws-binary-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [{ name: 'tail', value: 'ff', enabled: true, secret: false }],
        }),
    );
    await writeActiveEnvironments(root, { payments: 'local' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function resolved(template: string, binary: 'text' | 'base64' | 'hex', schema?: string) {
    return resolveWsSend(
        { root, repo: 'local', readSecret: () => Promise.resolve('') },
        {
            connectionId: 'echo',
            workspaceId: 'payments',
            template,
            origin: null,
            itemPath: null,
            binary,
            ...(schema === undefined ? {} : { schema }),
        },
        LOCAL,
    );
}

describe('a send of a binary message', () => {
    it('reads the bytes of the text once its variables are in', async () => {
        await expect(resolved('00 {{tail}}', 'hex')).resolves.toMatchObject({
            data: Uint8Array.of(0, 255),
        });
    });

    it('refuses a payload it cannot read, a variable nobody defined among them', async () => {
        await expect(resolved('00 {{nope}}', 'hex')).rejects.toThrow(PayloadUnreadableError);
        await expect(resolved('no es base64!', 'base64')).rejects.toThrow(PayloadUnreadableError);
    });

    it('holds only a payload written as text against its schema', async () => {
        const strict = '{"type":"object","required":["id"]}';

        await expect(resolved('{}', 'text', strict)).resolves.toMatchObject({ schemaUnmet: true });
        await expect(resolved('e30=', 'base64', strict)).resolves.not.toHaveProperty('schemaUnmet');
    });
});
