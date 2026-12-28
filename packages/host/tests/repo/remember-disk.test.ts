import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { diskHolds, rememberLeft, rememberText, windowText } from '../../src/repo/known-texts.js';
import { rememberDisk, rememberSeen } from '../../src/repo/remember-disk.js';
import { tempRepo } from './support/temp-repo.js';

const repo = tempRepo();

describe('taking the disk as what the window believes', () => {
    it('remembers the text of a file', async () => {
        await repo.write('a.yaml', 'one\n');

        await rememberDisk(repo.root(), ['a.yaml']);

        expect(diskHolds(repo.root(), 'a.yaml', 'one\n')).toBe(true);
    });

    it('remembers every file of a folder', async () => {
        await mkdir(join(repo.root(), 'dir', 'deep'), { recursive: true });
        await repo.write('dir/a.yaml', 'a\n');
        await repo.write('dir/deep/b.yaml', 'b\n');

        await rememberDisk(repo.root(), ['dir']);

        expect(diskHolds(repo.root(), 'dir/a.yaml', 'a\n')).toBe(true);
        expect(diskHolds(repo.root(), 'dir/deep/b.yaml', 'b\n')).toBe(true);
    });

    it('remembers a path that is not there as gone, with what was under it', async () => {
        rememberText(repo.root(), 'dir/a.yaml', 'a\n');
        rememberText(repo.root(), 'dir', 'x\n');

        await rm(join(repo.root(), 'dir'), { recursive: true, maxRetries: 10, force: true });
        await rememberDisk(repo.root(), ['dir']);

        expect(diskHolds(repo.root(), 'dir', null)).toBe(true);
        expect(diskHolds(repo.root(), 'dir/a.yaml', null)).toBe(true);
    });

    /** A move from the origin names every file it deleted: a walk for each one freezes main. */
    it('walks what the window holds once for all the paths that are gone', async () => {
        const gone = ['a.yaml', 'b.yaml', 'dir'];

        rememberText(repo.root(), 'dir/c.yaml', 'c\n');
        rememberText(repo.root(), 'kept.yaml', 'kept\n');

        const walks = vi.spyOn(Map.prototype, 'keys');

        await rememberDisk(repo.root(), gone);

        const ofTexts = walks.mock.contexts.filter(
            (map) => map instanceof Map && map.has('kept.yaml'),
        );

        walks.mockRestore();

        expect(ofTexts).toHaveLength(1);
        expect(gone.map((path) => diskHolds(repo.root(), path, null))).toEqual([true, true, true]);
        expect(diskHolds(repo.root(), 'dir/c.yaml', null)).toBe(true);
        expect(diskHolds(repo.root(), 'kept.yaml', 'kept\n')).toBe(true);
    });
});

describe('giving the window the disk of a change it asked for', () => {
    it('reads each file it noted at those places, except what the window had not read', async () => {
        await mkdir(join(repo.root(), 'dir'), { recursive: true });
        await repo.write('dir/a.yaml', 'a2\n');
        await repo.write('dir/b.yaml', 'b2\n');
        await repo.write('apart.yaml', 'apart\n');
        rememberText(repo.root(), 'dir/a.yaml', 'a\n');
        rememberText(repo.root(), 'dir/b.yaml', 'b\n');
        rememberText(repo.root(), 'dir/gone.yaml', 'gone\n');
        await rememberDisk(repo.root(), ['dir', 'dir/gone.yaml', 'apart.yaml']);

        await rememberSeen(repo.root(), ['dir'], new Set(['dir/b.yaml']));

        expect(windowText(repo.root(), 'dir/a.yaml')).toBe('a2\n');
        expect(windowText(repo.root(), 'dir/b.yaml')).toBe('b\n');
        expect(windowText(repo.root(), 'dir/gone.yaml')).toBeNull();
        expect(windowText(repo.root(), 'apart.yaml')).toBeUndefined();
    });

    /** A file changed again since main noted it holds something nobody has read. */
    it('keeps the base of a file that is no longer what main noted', async () => {
        await repo.write('a.yaml', 'edited since\n');
        rememberText(repo.root(), 'a.yaml', 'read\n');
        rememberLeft(repo.root(), 'a.yaml', 'noted\n');

        await rememberSeen(repo.root(), ['a.yaml'], new Set());

        expect(windowText(repo.root(), 'a.yaml')).toBe('read\n');
    });
});
