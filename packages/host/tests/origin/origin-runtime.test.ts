import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PushTarget } from '../../src/ipc/push-to-window.js';
import {
    bindRuntimeWindow,
    closeOriginRuntime,
    openingSettled,
    openOriginRuntime,
} from '../../src/origin/origin-runtime.js';
import { announceCommitted } from '../../src/repo/commit-events.js';
import { flushCommits, hasPendingCommit } from '../../src/repo/commit-scheduler.js';
import {
    announceConflictRecorded,
    announceConflictsChanged,
} from '../../src/repo/conflict-events.js';
import { windowText, rememberText } from '../../src/repo/known-texts.js';
import { silentReporting } from '../../src/testing/handler-harness.js';
import { runtimeOrigin, tempRepo } from '../repo/support/temp-repo.js';

const repo = tempRepo();

const FILE = 'workspaces/pagos/workspace.yaml';

/** What the watcher of the disk hears: a loaded Windows runner takes over a second. */
const HEARD = { interval: 20, timeout: 5000 };

/** What opening asks of git, which starts a process for every command. */
const GIT_DONE = { timeout: 10_000 };

const { logger } = silentReporting();

type Sent = { channel: string; message: unknown };

function target(sent: Sent[]): PushTarget {
    return {
        isDestroyed: () => false,
        webContents: { send: (channel, message) => sent.push({ channel, message }) },
    };
}

afterEach(async () => {
    closeOriginRuntime();
    // What the origin started as it opened may still run git in the folder about to go.
    await openingSettled();
});

describe('the runtime of the open origin', () => {
    /** A pulled change can take the rule out of `.gitignore`; opening puts it where none reaches. */
    it('puts the repo right on opening, before anything else runs in it', async () => {
        openOriginRuntime(runtimeOrigin(repo), logger);

        await vi.waitFor(async () => {
            expect(await readFile(join(repo.root(), '.git', 'info', 'exclude'), 'utf8')).toContain(
                '.mandor/',
            );
        }, GIT_DONE);
    });

    /** The app closed before the calm of a commit ran out: the edit is on disk and nowhere else. */
    it('commits on opening what the tree held out of every commit', async () => {
        await mkdir(join(repo.root(), 'workspaces', 'pagos'), { recursive: true });
        await repo.write(FILE, 'name: Pagos\n');

        openOriginRuntime(runtimeOrigin(repo), logger);

        await vi.waitFor(async () => {
            expect(await repo.subjects()).toContain(`update ${FILE}`);
        }, GIT_DONE);
        expect(await repo.dirty()).toBe('');
    });

    it('tells the window about a file written by hand and commits it', async () => {
        const sent: Sent[] = [];
        const unbind = bindRuntimeWindow(target(sent));

        openOriginRuntime(runtimeOrigin(repo), logger);
        await mkdir(join(repo.root(), 'workspaces', 'pagos'), { recursive: true });
        await repo.write(FILE, 'name: Pagos\n');

        await vi.waitFor(() => {
            expect(sent).toContainEqual({
                channel: CHANNELS.repoChanged,
                message: { changes: [{ area: 'workspace', workspaceId: 'pagos' }] },
            });
        }, HEARD);
        await flushCommits(repo.root());
        unbind();

        expect(await repo.subjects()).toContain(`update ${FILE}`);
    });

    /** Electron throws when the frame of the window went away between the check and the send. */
    it('writes to the log an outside edit it could not tell the window about', async () => {
        const lines: string[] = [];
        const unbind = bindRuntimeWindow({
            isDestroyed: () => false,
            webContents: {
                send: () => {
                    throw new Error('Render frame was disposed');
                },
            },
        });

        openOriginRuntime(runtimeOrigin(repo), {
            log: (_level, message) => lines.push(message),
            flush: () => Promise.resolve(),
        });
        await mkdir(join(repo.root(), 'workspaces', 'pagos'), { recursive: true });
        await repo.write(FILE, 'name: Pagos\n');

        await vi.waitFor(() => {
            expect(lines.join('\n')).toContain('Render frame was disposed');
        }, HEARD);
        unbind();
    });

    it('commits what it hears and says nothing while no window is bound', async () => {
        openOriginRuntime(runtimeOrigin(repo), logger);
        await repo.write('notes.txt', 'hola\n');

        // What is waited for is the edit being heard, which is memory; git runs once it is, outside
        // the wait, where a slow commit cannot use up its time.
        await vi.waitFor(() => {
            expect(hasPendingCommit(repo.root(), 'outside:')).toBe(true);
        }, HEARD);
        await flushCommits(repo.root());

        expect(await repo.subjects()).toContain('update notes.txt');
    });

    it('forgets what the window believed when the origin is left', () => {
        rememberText(repo.root(), FILE, 'name: Pagos\n');

        openOriginRuntime(runtimeOrigin(repo), logger);
        closeOriginRuntime();

        expect(windowText(repo.root(), FILE)).toBeUndefined();
    });

    it('stops listening when closed, and closing twice is harmless', async () => {
        const sent: Sent[] = [];
        const unbind = bindRuntimeWindow(target(sent));

        openOriginRuntime(runtimeOrigin(repo), logger);
        openOriginRuntime(runtimeOrigin(repo), logger);
        closeOriginRuntime();
        closeOriginRuntime();
        await repo.write('notes.txt', 'hola\n');
        unbind();

        expect(sent).toEqual([]);
    });
});

/** The clashes among what was sent: the list of them is told on its own channel. */
function clashes(sent: Sent[]): Sent[] {
    return sent.filter((each) => each.channel === CHANNELS.conflictRecorded);
}

describe('the clashes the window hears about', () => {
    it('pushes the entity of the file that holds a clash and the name the file carries', async () => {
        const sent: Sent[] = [];
        const unbind = bindRuntimeWindow(target(sent));

        await mkdir(join(repo.root(), 'workspaces', 'pagos', 'environments'), { recursive: true });
        await repo.write(
            'workspaces/pagos/environments/4t8k2m9x1c0d.yaml',
            'id: 4t8k2m9x1c0d\nname: Producción\n',
        );
        openOriginRuntime(runtimeOrigin(repo), logger);
        sent.length = 0;
        announceConflictRecorded(repo.root(), 'workspaces/pagos/environments/4t8k2m9x1c0d.yaml');
        await vi.waitFor(() => {
            expect(clashes(sent)).toHaveLength(1);
        });
        unbind();

        expect(clashes(sent)).toEqual([
            {
                channel: CHANNELS.conflictRecorded,
                message: {
                    entity: { area: 'environment', workspaceId: 'pagos', id: '4t8k2m9x1c0d' },
                    name: 'Producción',
                },
            },
        ]);
    });

    it('pushes an empty name when the file is gone or carries none', async () => {
        const sent: Sent[] = [];
        const unbind = bindRuntimeWindow(target(sent));

        openOriginRuntime(runtimeOrigin(repo), logger);
        announceConflictRecorded(repo.root(), 'workspaces/pagos/environments/prod.yaml');
        await vi.waitFor(() => {
            expect(clashes(sent)).toHaveLength(1);
        });
        unbind();

        expect(clashes(sent)[0]?.message).toEqual({
            entity: { area: 'environment', workspaceId: 'pagos', id: 'prod' },
            name: '',
        });
    });

    it('tells the window the list of clashes changed, only for the origin that is open', () => {
        const sent: Sent[] = [];
        const unbind = bindRuntimeWindow(target(sent));

        openOriginRuntime(runtimeOrigin(repo), logger);
        announceConflictsChanged('/another-repo');
        announceConflictsChanged(repo.root());
        unbind();

        expect(sent).toEqual([{ channel: CHANNELS.conflictChanged, message: {} }]);
    });

    it('tells the window the history moved, only for the origin that is open', () => {
        const sent: Sent[] = [];
        const unbind = bindRuntimeWindow(target(sent));

        openOriginRuntime(runtimeOrigin(repo), logger);
        announceCommitted('/another-repo');
        announceCommitted(repo.root());
        unbind();
        announceCommitted(repo.root());

        expect(sent).toEqual([{ channel: CHANNELS.changesMoved, message: {} }]);
    });

    it('says nothing of a file outside the shape of a repo', () => {
        const sent: Sent[] = [];
        const unbind = bindRuntimeWindow(target(sent));

        openOriginRuntime(runtimeOrigin(repo), logger);
        announceConflictRecorded(repo.root(), 'notes.txt');
        unbind();

        expect(clashes(sent)).toEqual([]);
    });

    it('stops at the unbind, and a window that was replaced is not spoken to', async () => {
        const old: Sent[] = [];
        const fresh: Sent[] = [];
        const unbindOld = bindRuntimeWindow(target(old));
        const unbindFresh = bindRuntimeWindow(target(fresh));

        openOriginRuntime(runtimeOrigin(repo), logger);
        announceConflictRecorded(repo.root(), 'workspaces/pagos/workspace.yaml');
        await vi.waitFor(() => {
            expect(clashes(fresh)).toHaveLength(1);
        });
        unbindOld();
        unbindFresh();
        announceConflictRecorded(repo.root(), 'workspaces/pagos/workspace.yaml');

        expect(clashes(old)).toEqual([]);
        expect(clashes(fresh)).toHaveLength(1);
    });
});
