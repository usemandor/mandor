import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { indexAsDisk } from '../../src/repo/index-as-disk.js';
import { initRepo } from '../../src/repo/init-repo.js';
import { withFixedIdentity } from '../support/git-environment.js';
import { commitFile } from '../support/remote.js';
import { createRepo, removeRepo, type Repo } from '../support/repo.js';

let repo: Repo;

beforeEach(async () => {
    withFixedIdentity();
    repo = await createRepo();
    await initRepo(repo.root);
});

afterEach(async () => {
    await removeRepo(repo);
});

describe('making the index say what the disk says (index-as-disk)', () => {
    it('takes a new file, a deleted one and one that is nowhere, in one call', async () => {
        await commitFile(repo.root, 'a.txt', 'one\n', 'add a.txt');
        await rm(join(repo.root, 'a.txt'));
        await writeFile(join(repo.root, 'b c.txt'), 'two\n', 'utf8');

        await indexAsDisk(repo.root, ['a.txt', 'b c.txt', 'never.txt']);

        expect(await run(['status', '--porcelain'], repo.root)).toBe('D  a.txt\nA  "b c.txt"');
    });
});
