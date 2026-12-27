import { execFile } from 'node:child_process';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { commitAll } from '../../src/repo/commit-all.js';
import { refusedPaths } from '../../src/repo/refused-paths.js';
import { withoutIdentity } from '../support/git-environment.js';
import { initializedRepos, removeRepo, type Repo } from '../support/repo.js';

const initialized = initializedRepos();

let repo: Repo;
let root: string;

beforeEach(async () => {
    repo = await initialized();
    root = repo.root;

    withoutIdentity();
});

afterEach(async () => {
    await removeRepo(repo);
});

function write(path: string): Promise<void> {
    return writeFile(join(root, path), 'name: uno\n', 'utf8');
}

describe('what of a commit git does not take', () => {
    /** A repo with no commit inside the repo is one thing `add` refuses, whole list and all. */
    it('is named, once the rest is in the index', async () => {
        await write('a.yaml');
        await write('gone.yaml');
        await commitAll(root, 'create item a');
        await rm(join(root, 'gone.yaml'));
        await write('b.yaml');
        await promisify(execFile)('git', ['init', '-q', join(root, 'nested')]);

        await expect(refusedPaths(root, ['gone.yaml', 'b.yaml', 'nested/'])).resolves.toEqual([
            'nested/',
        ]);
    });

    it('is nothing when git takes them all', async () => {
        await write('a.yaml');

        await expect(refusedPaths(root, ['a.yaml', 'missing.yaml'])).resolves.toEqual([]);
    });
});
