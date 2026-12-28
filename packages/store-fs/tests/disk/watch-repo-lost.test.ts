import type * as Fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DiskChange } from '../../src/disk/disk-change.js';
import { type RepoWatcher, watchRepo } from '../../src/disk/watch-repo.js';

/** The watches asked for, silent until a test speaks through them. */
const watches = vi.hoisted(() => [] as EventEmitter[]);

vi.mock('node:fs', async () => ({
    ...(await vi.importActual<typeof Fs>('node:fs')),
    watch: () => {
        const watcher = Object.assign(new EventEmitter(), { close: () => undefined });

        watches.push(watcher);

        return watcher;
    },
}));

let root = '';
let watcher: RepoWatcher;
let lost = 0;
let batches: DiskChange[][] = [];

/** What Windows says once more was written than its buffer holds: an event with no name. */
function unnamed(watch: number): void {
    watches[watch]?.emit('change', 'change', null);
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-watch-lost-'));
    await mkdir(join(root, 'workspaces'));
    watches.length = 0;
    lost = 0;
    batches = [];
    vi.useFakeTimers();
    watcher = watchRepo(root, (changes) => batches.push(changes), 10);
    watcher.onLost(() => {
        lost += 1;
    });
});

afterEach(async () => {
    watcher.dispose();
    vi.useRealTimers();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('a watch that lost events', () => {
    it('says so once for a whole burst, after it goes quiet', () => {
        const below = 1;

        for (let at = 0; at < 20; at += 1) {
            unnamed(below);
        }

        vi.advanceTimersByTime(400);
        watches[below]?.emit('change', 'change', 'pagos/workspace.yaml');
        vi.advanceTimersByTime(400);

        expect(lost).toBe(0);

        vi.advanceTimersByTime(100);

        expect(lost).toBe(1);
        expect(batches).toEqual([[{ kind: 'changed', path: 'workspaces/pagos/workspace.yaml' }]]);
    });

    it('says so for the watch of the root too', () => {
        unnamed(0);
        vi.advanceTimersByTime(500);

        expect(lost).toBe(1);
    });

    it('says nothing while every event names its file', () => {
        watches[1]?.emit('change', 'rename', 'pagos/workspace.yaml');
        vi.advanceTimersByTime(5000);

        expect(lost).toBe(0);
    });

    it('keeps watching with nobody there to hear of a loss', () => {
        const alone = watchRepo(root, () => undefined, 10);

        watches.at(-1)?.emit('change', 'change', null);

        expect(() => vi.advanceTimersByTime(5000)).not.toThrow();
        alone.dispose();
    });

    it('says nothing once disposed', () => {
        unnamed(1);
        watcher.dispose();
        vi.advanceTimersByTime(5000);

        expect(lost).toBe(0);
    });
});
