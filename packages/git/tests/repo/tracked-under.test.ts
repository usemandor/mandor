import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { commitAll } from '../../src/repo/commit-all.js';
import { trackedUnder } from '../../src/repo/tracked-under.js';
import { initializedRepos, removeRepo, type Repo } from '../support/repo.js';

const initialized = initializedRepos();

let repo: Repo;

beforeEach(async () => {
    repo = await initialized();

    await mkdir(join(repo.root, 'dir', 'deep'), { recursive: true });
    await writeFile(join(repo.root, 'dir', 'a.yaml'), 'a\n', 'utf8');
    await writeFile(join(repo.root, 'dir', 'deep', 'b c.yaml'), 'b\n', 'utf8');
    await writeFile(join(repo.root, 'other.yaml'), 'o\n', 'utf8');
    await commitAll(repo.root, 'files');
});

afterEach(async () => {
    await removeRepo(repo);
});

describe('the files git holds at some places', () => {
    it('lists those at them and under them, gone from disk or not', async () => {
        await rm(join(repo.root, 'dir'), { recursive: true, maxRetries: 10 });

        expect(await trackedUnder(repo.root, ['dir', 'other.yaml', 'never.yaml'])).toEqual([
            'dir/a.yaml',
            'dir/deep/b c.yaml',
            'other.yaml',
        ]);
    });

    it('lists nothing for no place', async () => {
        expect(await trackedUnder(repo.root, [])).toEqual([]);
    });
});
