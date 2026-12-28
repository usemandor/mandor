import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initRepo } from '@mandor/git';
import { CHANNELS, type Result } from '@mandor/ipc';
import {
    createScriptVariables,
    forgetSessionSecrets,
    rememberSessionSecrets,
} from '@mandor/runner';
import type { Environment } from '@mandor/schema';
import { createWorkspace, docsDir, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerDocHandlers } from '../../src/doc/doc.handlers.js';
import { registerEnvironmentHandlers } from '../../src/environment/environment.handlers.js';
import { registerGlobalsHandlers } from '../../src/globals/globals.handlers.js';
import { redactedIpc } from '../../src/ipc/redacted-ipc.js';
import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { flushAllCommits } from '../../src/repo/commit-scheduler.js';
import { silentReporting, spyIpc, type IpcSpy } from '../../src/testing/handler-harness.js';
import { copiedRepo } from '../support/copied-repo.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

/** Long enough to be hidden, and shaped like what a user pastes into a token field. */
const VALUE = 'tok_9f4c2ae7';
const WORKSPACE = { workspaceId: 'pagos' };
const TOKEN = { name: 'TOKEN', value: VALUE, enabled: true, secret: true };

let ipc: IpcSpy;
let disposers: (() => void)[];
let root: string;
let userDataDir: string;

const freshRepo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'pagos', name: 'Pagos', kind: 'async' });
    await initRepo(root);
});

beforeEach(async () => {
    root = await freshRepo();
    userDataDir = await mkdtemp(join(tmpdir(), 'mandor-user-'));
    ipc = spyIpc();

    const redacting = redactedIpc(ipc);

    disposers = [
        registerDocHandlers(redacting),
        registerGlobalsHandlers(redacting, { userDataDir }),
        registerEnvironmentHandlers(redacting, {
            userDataDir,
            scriptVariables: createScriptVariables(),
            ...silentReporting(),
        }),
    ];
    setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root });
    rememberSessionSecrets([VALUE]);
});

afterEach(async () => {
    await flushAllCommits();

    for (const dispose of disposers) {
        dispose();
    }

    setActiveOrigin(null);
    forgetSessionSecrets();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
    await rm(userDataDir, { recursive: true, maxRetries: 10, force: true });
});

describe('the work of the user, handed to the window to edit', () => {
    it('keeps what was written when it is read, edited and saved', async () => {
        const request = { ...WORKSPACE, name: 'guia.md' };
        const file = join(docsDir(root, 'pagos'), 'guia.md');

        await mkdir(docsDir(root, 'pagos'), { recursive: true });
        await writeFile(file, `Authorization: Bearer ${VALUE}\n`, 'utf8');

        const read = (await ipc.call(CHANNELS.docRead, request)) as Result<string>;

        if (!read.ok) {
            throw new Error('the doc was not read');
        }

        await ipc.call(CHANNELS.docWrite, { ...request, text: `${read.value}One more line.\n` });

        await expect(readFile(file, 'utf8')).resolves.toBe(
            `Authorization: Bearer ${VALUE}\nOne more line.\n`,
        );
    });
});

describe('the value of a variable marked secret', () => {
    it('is in no answer about an environment', async () => {
        const created = (await ipc.call(CHANNELS.environmentCreate, {
            ...WORKSPACE,
            name: 'Prod',
        })) as Result<Environment>;

        if (!created.ok) {
            throw new Error('the environment was not created');
        }

        const updated = await ipc.call(CHANNELS.environmentUpdate, {
            ...WORKSPACE,
            environmentId: created.value.id,
            changes: { variables: [TOKEN] },
        });
        const listed = await ipc.call(CHANNELS.environmentList, WORKSPACE);

        expect(updated).toMatchObject({ ok: true });
        expect(listed).toMatchObject({ ok: true, value: [{ name: 'Prod' }] });
        expect(JSON.stringify([created, updated, listed])).not.toContain(VALUE);
    });

    it('is in no answer about the globals', async () => {
        const written = await ipc.call(CHANNELS.globalsWrite, { globals: { variables: [TOKEN] } });
        const read = await ipc.call(CHANNELS.globalsRead, {});

        expect(written).toMatchObject({ ok: true });
        expect(read).toMatchObject({ ok: true, value: { variables: [{ name: 'TOKEN' }] } });
        expect(JSON.stringify([written, read])).not.toContain(VALUE);
    });
});
