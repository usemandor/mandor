import type * as Fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { headCommit } from '@mandor/git';
import type { ChangedEntity } from '@mandor/schema';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type OriginWatcher, watchOrigin } from '../../src/origin/watch-origin.js';
import { flushCommits } from '../../src/repo/commit-scheduler.js';
import { silentReporting } from '../../src/testing/handler-harness.js';
import { runtimeOrigin, tempRepo } from '../repo/support/temp-repo.js';

/** The watches asked for, silent until a test speaks through them. */
const watches = vi.hoisted(() => [] as (EventEmitter & { closed: boolean })[]);

vi.mock('node:fs', async () => ({
    ...(await vi.importActual<typeof Fs>('node:fs')),
    watch: () => {
        const watcher = Object.assign(new EventEmitter(), {
            closed: false,
            close: () => {
                watcher.closed = true;
            },
        });

        watches.push(watcher);

        return watcher;
    },
}));

const repo = tempRepo();

const FILE = 'workspaces/pagos/workspace.yaml';

let watcher: OriginWatcher | null = null;

function open(): number {
    return watches.filter((watch) => !watch.closed).length;
}

function watched(push: (entities: ChangedEntity[]) => void, logger = silentReporting().logger) {
    const { userDataDir, id } = runtimeOrigin(repo);

    watcher = watchOrigin(
        {
            root: repo.root(),
            home: { userDataDir, repo: id },
            openedOn: headCommit(repo.root()),
        },
        logger,
        push,
    );
}

/** What Windows says once more was written than its buffer holds: an event with no name. */
function overflow(): void {
    watches.at(-1)?.emit('change', 'change', null);
}

afterEach(() => {
    watcher?.dispose();
    watcher = null;
    watches.length = 0;
});

describe('an origin whose watch lost events', () => {
    it('is looked at again: the window hears what changed and the history takes it', async () => {
        const pushes: ChangedEntity[][] = [];

        await mkdir(join(repo.root(), 'workspaces', 'pagos'), { recursive: true });
        watched((entities) => pushes.push(entities));
        await repo.write(FILE, 'name: Pagos\n');
        overflow();

        await vi.waitFor(
            () => {
                expect(pushes).toEqual([[{ area: 'workspace', workspaceId: 'pagos' }]]);
            },
            { timeout: 5000 },
        );
        await flushCommits(repo.root());

        expect(await repo.dirty()).toBe('');
    });

    it('says in the log that it could not be looked at, and goes on', async () => {
        const { logger } = silentReporting();
        const log = vi.spyOn(logger, 'log');

        watched(() => undefined, logger);
        await rm(join(repo.root(), '.git'), { recursive: true, force: true, maxRetries: 10 });
        overflow();

        await vi.waitFor(
            () => {
                expect(log).toHaveBeenCalledWith(
                    'warn',
                    expect.stringContaining('could not be looked at again'),
                );
            },
            { timeout: 5000 },
        );
    });
});

describe('a write of many files', () => {
    it('runs with nobody watching, and what another wrote meanwhile is read after it', async () => {
        const pushes: ChangedEntity[][] = [];

        await mkdir(join(repo.root(), 'workspaces', 'pagos'), { recursive: true });
        watched((entities) => pushes.push(entities));

        const during = await watcher?.quietly(async () => {
            await repo.write(FILE, 'name: Pagos\n');

            return open();
        });

        expect(during).toBe(0);
        expect(open()).toBeGreaterThan(0);
        await vi.waitFor(
            () => {
                expect(pushes).toEqual([[{ area: 'workspace', workspaceId: 'pagos' }]]);
            },
            { timeout: 5000 },
        );
        await flushCommits(repo.root());
    });

    it('is watched again when the write fails', async () => {
        watched(() => undefined);

        await expect(
            watcher?.quietly(() => Promise.reject(new Error('disk full'))),
        ).rejects.toThrow('disk full');
        expect(open()).toBeGreaterThan(0);
    });

    it('is not watched again once the origin was left', async () => {
        watched(() => undefined);

        await watcher?.quietly(() => {
            watcher?.dispose();

            return Promise.resolve();
        });

        expect(open()).toBe(0);
    });
});
