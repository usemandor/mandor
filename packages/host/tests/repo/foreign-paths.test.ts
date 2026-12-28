import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { commitAll } from '@mandor/git';
import { describe, expect, it } from 'vitest';

import { foreignPaths } from '../../src/repo/foreign-paths.js';
import { rememberGone, rememberText } from '../../src/repo/known-texts.js';
import { tempRepo } from './support/temp-repo.js';

const repo = tempRepo();

describe('the paths of a batch somebody else wrote or took away', () => {
    it('names once each file written by hand, and no temporary of a write', async () => {
        const temporary = '.0f8e2a6c-1b2d-4c3e-9f4a-5b6c7d8e9f0a.tmp';

        await repo.write('a.yaml', 'a\n');
        await repo.write(temporary, 'a');

        expect(await foreignPaths(repo.root(), ['a.yaml', temporary, 'a.yaml'])).toEqual([
            'a.yaml',
        ]);
    });

    it('names the files of a folder that went, but not the ones already known gone', async () => {
        await mkdir(join(repo.root(), 'dir'));
        await repo.write('dir/a.yaml', 'a\n');
        await repo.write('dir/b.yaml', 'b\n');
        await commitAll(repo.root(), 'dir');
        rememberText(repo.root(), 'dir/c.yaml', 'c\n');
        rememberGone(repo.root(), ['dir/b.yaml']);
        await rm(join(repo.root(), 'dir'), { recursive: true, maxRetries: 10 });

        expect(await foreignPaths(repo.root(), ['dir'])).toEqual(['dir/c.yaml', 'dir/a.yaml']);
    });

    /** A folder that changed is named too: what it holds is told by its own events. */
    it('does not go through a folder when nothing went', async () => {
        await mkdir(join(repo.root(), 'dir'));
        await repo.write('dir/a.yaml', 'a\n');

        expect(await foreignPaths(repo.root(), ['dir'])).toEqual([]);
    });
});
