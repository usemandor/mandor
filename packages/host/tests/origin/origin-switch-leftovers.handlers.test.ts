import { execFile } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { CHANNELS, type OpenedOrigin, type Result } from '@mandor/ipc';
import { inTurn, loadRepo } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PushTarget } from '../../src/ipc/push-to-window.js';
import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { bindRuntimeWindow, openOriginRuntime } from '../../src/origin/origin-runtime.js';
import { silentReporting } from '../../src/testing/handler-harness.js';
import { LONG_STEM, leaveOut } from '../support/leave-out.js';
import { dirtyFiles } from '../support/repo-history.js';
import {
    localOriginRepo,
    setupOriginHandlers,
    teardownOriginHandlers,
    type OriginHandlersFixture,
} from './origin-handlers-fixture.js';

vi.mock('electron', async () => ({
    app: { getPath: () => '' },
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

/** Enough files, with names this long, that git cannot take them all while the answer is on its way. */
const LEFT_OUT = 800;

const exec = promisify(execFile);
const localRepo = localOriginRepo();

let fixture: OriginHandlersFixture;

beforeEach(async () => {
    fixture = await setupOriginHandlers(localRepo);
});

afterEach(async () => {
    await teardownOriginHandlers(fixture);
});

/** What main does before the window exists: the local origin is open and catching up. */
function openAsMain(): void {
    const root = fixture.localRoot;

    setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root });
    openOriginRuntime(
        { root, id: 'local', userDataDir: fixture.userData },
        silentReporting().logger,
        { name: 'Local', kind: 'local', access: () => Promise.reject(new Error('no remote')) },
    );
}

function switchToLocal(): Promise<Result<OpenedOrigin>> {
    const answer = fixture.ipc.call(CHANNELS.originSwitch, { id: 'local' });

    return answer as Promise<Result<OpenedOrigin>>;
}

/** Two sides renamed the workspace and the merge of one into the other was never ended. */
async function leaveMergeOpen(root: string): Promise<void> {
    const [workspaceId = ''] = await readdir(join(root, 'workspaces'));
    const file = join(root, 'workspaces', workspaceId, 'workspace.yaml');
    const text = await readFile(file, 'utf8');
    const git = (...args: string[]): Promise<unknown> =>
        exec('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root });
    const rename = async (name: string): Promise<void> => {
        await writeFile(file, text.replace('Personal', name), 'utf8');
        await git('commit', '-qam', name);
    };

    await git('checkout', '-q', '-b', 'theirs');
    await rename('Theirs');
    await git('checkout', '-q', '-');
    await rename('Ours');
    await git('merge', 'theirs').catch(() => undefined);
}

describe('the window opening its origin', () => {
    it('answers while what the tree held out of history is still being committed', async () => {
        await leaveOut(fixture.localRoot, LEFT_OUT, LONG_STEM);
        openAsMain();

        const opened = await switchToLocal();
        const pending = await dirtyFiles(fixture.localRoot);

        expect(opened.ok).toBe(true);
        expect(pending.length).toBeGreaterThan(0);
    });

    /** Closing it to open it again would start over everything that was on its way. */
    it('keeps following the origin it already has open instead of opening it again', async () => {
        const sent: unknown[] = [];
        const target: PushTarget = {
            isDestroyed: () => false,
            webContents: { send: (channel, message) => sent.push({ channel, message }) },
        };
        const unbind = bindRuntimeWindow(target);

        openAsMain();
        sent.length = 0;
        await switchToLocal();
        unbind();

        expect(sent).toEqual([]);
    });

    /** A merge left open holds markers in the files: read before it is undone, they read as broken. */
    it('reads the repo only once a merge left half way is undone', async () => {
        await leaveMergeOpen(fixture.localRoot);
        // Nothing can undo the merge while the turn is taken.
        const release = holdTurn(fixture.localRoot);

        const answer = switchToLocal();

        await readOften(fixture.localRoot);
        release();
        const opened = await answer;

        expect(opened.ok && opened.value.workspaces.map((each) => each.name)).toEqual(['Ours']);
    });
});

/** Takes the turn of the repo and keeps it: whatever asks git to work there waits. */
function holdTurn(root: string): () => void {
    let release = (): void => undefined;

    void inTurn(
        root,
        () =>
            new Promise<void>((resolve) => {
                release = resolve;
            }),
    );

    return () => {
        release();
    };
}

/** Reads the repo far more times than an answer that does not wait needs to have read it once. */
async function readOften(root: string): Promise<void> {
    for (let read = 0; read < 20; read += 1) {
        await loadRepo(root);
    }
}
