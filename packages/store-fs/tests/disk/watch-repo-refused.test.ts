import type * as Fs from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type RepoWatcher, watchRepo } from '../../src/disk/watch-repo.js';

/** Which watches the system refuses, as Linux does once its inotify limit is reached. */
const refused = vi.hoisted(() => ({ every: false, recursive: false }));

vi.mock('node:fs', async () => {
    const actual = await vi.importActual<typeof Fs>('node:fs');

    return {
        ...actual,
        watch: (path: string, options: { encoding: 'utf8'; recursive?: boolean }) => {
            if (refused.every || (refused.recursive && options.recursive === true)) {
                throw new Error('ENOSPC: System limit for number of file watchers reached');
            }

            return actual.watch(path, options);
        },
    };
});

let root = '';
let watcher: RepoWatcher | null = null;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-watch-refused-'));
});

afterEach(async () => {
    watcher?.dispose();
    watcher = null;
    refused.every = false;
    refused.recursive = false;
    await rm(root, { recursive: true, force: true });
});

describe('a repo the system refuses to watch', () => {
    it('is opened all the same, and the listener hears why nothing will be seen', async () => {
        const heard: unknown[] = [];

        await mkdir(join(root, 'workspaces'));
        refused.every = true;

        watcher = watchRepo(
            root,
            () => undefined,
            undefined,
            (error) => heard.push(error),
        );

        expect(heard.map(String)).toEqual([
            expect.stringContaining('ENOSPC'),
            expect.stringContaining('ENOSPC'),
        ]);
    });

    /** The directory that comes later is watched from inside a listener: a throw there is fatal. */
    it('tells of it too when the workspaces appear and cannot be watched', async () => {
        refused.recursive = true;

        const heard = new Promise<unknown>((resolve) => {
            watcher = watchRepo(root, () => undefined, undefined, resolve);
        });

        await mkdir(join(root, 'workspaces'));

        await expect(heard.then(String)).resolves.toContain('ENOSPC');
    });
});
