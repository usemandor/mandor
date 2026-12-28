import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initRepo } from '@mandor/git';
import { CHANNELS } from '@mandor/ipc';
import { createScriptVariables, type ScriptVariables } from '@mandor/runner';
import { createEnvironment, type Variable } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeRepoTree, everyTurnOver } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerEnvironmentHandlers } from '../../src/environment/environment.handlers.js';
import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { silentReporting, spyIpc, type IpcSpy } from '../../src/testing/handler-harness.js';
import { copiedRepo } from '../support/copied-repo.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const AT = { workspaceId: 'pagos', environmentId: 'prod' };
const PLACE = { origin: 'local', ...AT };

function variable(name: string, value: string, more: Partial<Variable> = {}): Variable {
    return { name, value, enabled: true, secret: false, ...more };
}

const WRITTEN = [
    variable('page', '1'),
    variable('host', 'http://a'),
    variable('token', '', { secret: true }),
];

const freshRepo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'pagos', name: 'Pagos', kind: 'async' });
    await writeEnvironment(
        root,
        'pagos',
        createEnvironment({ id: 'prod', name: 'Prod', variables: WRITTEN }),
    );
    await initRepo(root);
});

let ipc: IpcSpy;
let dispose: () => void;
let root: string;
let userData: string;
let scriptVariables: ScriptVariables;

beforeEach(async () => {
    root = await freshRepo();
    userData = await mkdtemp(join(tmpdir(), 'mandor-user-'));
    ipc = spyIpc();
    scriptVariables = createScriptVariables();
    dispose = registerEnvironmentHandlers(ipc, {
        userDataDir: userData,
        scriptVariables,
        ...silentReporting(),
    });
    setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root });
    scriptVariables.apply(PLACE, 0, [
        { name: 'page', value: 'from-script' },
        { name: 'host', value: 'from-script' },
        { name: 'token', value: 'from-script' },
    ]);
});

afterEach(async () => {
    await everyTurnOver();
    dispose();
    setActiveOrigin(null);
    await rm(root, { recursive: true, maxRetries: 10, force: true });
    await rm(userData, { recursive: true, maxRetries: 10, force: true });
});

function save(changes: object): Promise<unknown> {
    return ipc.call(CHANNELS.environmentUpdate, { ...AT, changes });
}

describe('what a script set over an environment the person edits', () => {
    it('gives way to the value written by hand, and only under that name', async () => {
        const [, host = WRITTEN[1], token = WRITTEN[2]] = WRITTEN;

        await expect(
            save({ variables: [variable('page', '2'), host, token] }),
        ).resolves.toMatchObject({ ok: true });

        expect(scriptVariables.values(PLACE)).toEqual({
            host: 'from-script',
            token: 'from-script',
        });
    });

    it('stays when the edit leaves the values as they were', async () => {
        await save({ name: 'Production' });
        await save({ variables: WRITTEN });

        expect(scriptVariables.values(PLACE)).toMatchObject({ page: 'from-script' });
    });

    it('goes with the environment, and no other loses its own', async () => {
        const other = { ...PLACE, environmentId: 'dev' };

        scriptVariables.apply(other, 0, [{ name: 'page', value: 'dev' }]);

        await expect(ipc.call(CHANNELS.environmentDelete, AT)).resolves.toMatchObject({ ok: true });

        expect(scriptVariables.values(PLACE)).toEqual({});
        expect(scriptVariables.values(other)).toEqual({ page: 'dev' });
    });
});
