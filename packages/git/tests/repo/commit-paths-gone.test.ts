import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Run from '../../src/git/run.js';
import { run } from '../../src/git/run.js';
import { commitAll } from '../../src/repo/commit-all.js';
import { commitPaths } from '../../src/repo/commit-paths.js';
import { withoutIdentity } from '../support/git-environment.js';
import { initializedRepos, removeRepo, type Repo } from '../support/repo.js';

vi.mock('../../src/git/run.js', async () => {
    const actual = await vi.importActual<typeof Run>('../../src/git/run.js');

    return { ...actual, run: vi.fn(actual.run) };
});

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

/** How many processes of git answered what is in the index. */
function listings(): number {
    return vi.mocked(run).mock.calls.filter(([args]) => args[0] === 'ls-files').length;
}

describe('committing paths that are no longer on disk', () => {
    /** A process for each would hold the turn of the repo for seconds after a big delete. */
    it('asks git once, however many of them there are', async () => {
        const files = Array.from({ length: 40 }, (_, index) => `gone-${String(index)}.yaml`);

        await mkdir(join(root, 'old'));
        await writeFile(join(root, 'old', 'inside.yaml'), 'name: dentro\n', 'utf8');
        await Promise.all(
            files.map((file) => writeFile(join(root, file), `name: ${file}\n`, 'utf8')),
        );
        await commitAll(root, 'add items');
        await Promise.all(
            [...files, 'old'].map((path) =>
                rm(join(root, path), { recursive: true, maxRetries: 10 }),
            ),
        );
        vi.mocked(run).mockClear();

        const paths = [...files, 'old', 'never-was.yaml'];

        await expect(commitPaths(root, paths, 'delete items')).resolves.toBe(true);
        expect(listings()).toBe(1);
        expect(await run(['ls-files', '--', ...files, 'old'], root)).toBe('');
        expect(await run(['status', '--porcelain'], root)).toBe('');
    });

    /** A commit of many files is staged in parts first: by then git holds none of them. */
    it('commits a removal that is in the index already, a folder gone whole too', async () => {
        await mkdir(join(root, 'old'));
        await writeFile(join(root, 'old', 'inside.yaml'), 'name: dentro\n', 'utf8');
        await writeFile(join(root, 'gone.yaml'), 'name: fuera\n', 'utf8');
        await commitAll(root, 'add items');
        await run(['rm', '-r', '-q', '--', 'gone.yaml', 'old'], root);

        await expect(
            commitPaths(root, ['gone.yaml', 'old', 'never-was.yaml'], 'delete items'),
        ).resolves.toBe(true);
        expect(await run(['status', '--porcelain'], root)).toBe('');
    });

    /** An emptied origin keeps its folder of workspaces, with nothing git knows in it. */
    it('saves the rest beside a folder that holds nothing', async () => {
        await mkdir(join(root, 'emptied'));
        await writeFile(join(root, 'gone.yaml'), 'name: fuera\n', 'utf8');
        await commitAll(root, 'add item');
        await rm(join(root, 'gone.yaml'));

        await expect(commitPaths(root, ['gone.yaml', 'emptied'], 'delete item')).resolves.toBe(
            true,
        );
        expect(await run(['status', '--porcelain'], root)).toBe('');
    });

    it('makes no commit of a path git never knew, and asks nothing when all are there', async () => {
        await expect(commitPaths(root, ['never-was.yaml'], 'delete item')).resolves.toBe(false);

        await writeFile(join(root, 'mine.yaml'), 'name: mio\n', 'utf8');
        vi.mocked(run).mockClear();

        await expect(commitPaths(root, ['mine.yaml'], 'add item')).resolves.toBe(true);
        expect(listings()).toBe(0);
    });
});
