import { rm } from 'node:fs/promises';

import { initRepo } from '@mandor/git';
import { type Channel, CHANNELS, type Result } from '@mandor/ipc';
import { createWorkspace, everyTurnOver, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach } from 'vitest';

import { registerModelHandlers } from '../../src/named-model/model.handlers.js';
import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { flushAllCommits } from '../../src/repo/commit-scheduler.js';
import { spyIpc, type IpcSpy } from '../../src/testing/handler-harness.js';
import { copiedRepo } from '../support/copied-repo.js';

const WORKSPACE = { workspaceId: 'api-de-pagos' };

export const MODELS = 'workspaces/api-de-pagos/models';

async function layOut(root: string): Promise<void> {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'api-de-pagos', name: 'API de pagos', kind: 'sync' });
    await initRepo(root);
}

/** A fresh repo with the handlers of the models over it, for every test of a file. */
export function modelsOnScreen() {
    const screen = { root: '', call };
    // Asked for by each test file: the module is shared by those of a worker, and its hooks are not.
    const freshRepo = copiedRepo(layOut);
    let ipc: IpcSpy;
    let dispose: () => void;

    beforeEach(async () => {
        screen.root = await freshRepo();
        ipc = spyIpc();
        dispose = registerModelHandlers(ipc);
        setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root: screen.root });
    });

    afterEach(async () => {
        await flushAllCommits();
        await everyTurnOver();
        dispose();
        setActiveOrigin(null);
        await rm(screen.root, { recursive: true, maxRetries: 10, force: true });
    });

    /** A call of the window about the workspace of the test. */
    function call(channel: Channel, payload: object = {}): Promise<Result<unknown>> {
        return ipc.call(channel, { ...WORKSPACE, ...payload }) as Promise<Result<unknown>>;
    }

    return screen;
}

export { CHANNELS };
