import type * as Fs from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type RepoWatcher, watchRepo } from '../../src/disk/watch-repo.js';

/** Which watches the system refuses, as Linux does once its inotify limit is reached. */
const refused = vi.hoisted(() => ({ every: false, recursive: false }));

/** The watches the system granted, to take one back as it does when it fails later on. */
const granted = vi.hoisted(() => [] as { watcher: Fs.FSWatcher; recursive: boolean }[]);

vi.mock('node:fs', async () => {
    const actual = await vi.importActual<typeof Fs>('node:fs');

    return {
        ...actual,
        watch: (path: string, options: { encoding: 'utf8'; recursive?: boolean }) => {
            if (refused.every || (refused.recursive && options.recursive === true)) {
                throw new Error('ENOSPC: System limit for number of file watchers reached');
            }

            const watcher = actual.watch(path, options);

            granted.push({ watcher, recursive: options.recursive === true });

            return watcher;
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
    granted.length = 0;
    await rm(root, { recursive: true, maxRetries: 10, force: true });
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

    it('is opened all the same by a caller that does not ask why', () => {
        refused.every = true;

        expect(() => {
            watcher = watchRepo(root, () => undefined);
        }).not.toThrow();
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

/** An `error` nobody hears ends the process, and a watcher that failed is of no more use. */
describe('a watch the system takes back', () => {
    it('lets go of both watches and says why, when the one lost is that of the root', async () => {
        const heard: unknown[] = [];
        const lost = new Error('EPERM');

        await mkdir(join(root, 'workspaces'));
        watcher = watchRepo(
            root,
            () => undefined,
            undefined,
            (error) => heard.push(error),
        );

        const closed = granted.map((each) => vi.spyOn(each.watcher, 'close'));

        granted[0]?.watcher.emit('error', lost);

        expect(heard).toEqual([lost]);
        expect(closed.map((close) => close.mock.calls.length)).toEqual([1, 1]);
    });

    it('keeps watching the root and replaces the lost watch of the workspaces', async () => {
        const heard: unknown[] = [];
        const changes: unknown[] = [];
        const lost = new Error('EPERM');

        await mkdir(join(root, 'workspaces'));
        watcher = watchRepo(
            root,
            (batch) => changes.push(...batch),
            10,
            (error) => heard.push(error),
        );

        const [top, below] = [...granted];

        below?.watcher.emit('error', lost);
        // What the system says when the directory comes back.
        top?.watcher.emit('change', 'rename', 'workspaces');
        await writeFile(join(root, 'mandor.yaml'), 'name: Otro\n', 'utf8');

        expect(heard).toEqual([lost]);
        expect(granted.map((each) => each.recursive)).toEqual([false, true, true]);
        await vi.waitFor(() => {
            expect(changes).toContainEqual({ kind: 'changed', path: 'mandor.yaml' });
        });
    });
});
