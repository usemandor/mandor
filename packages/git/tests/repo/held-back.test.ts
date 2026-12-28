import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { commitAll } from '../../src/repo/commit-all.js';
import { commitPaths } from '../../src/repo/commit-paths.js';
import { holdingSecrets } from '../../src/repo/held-back.js';
import { initRepo } from '../../src/repo/init-repo.js';
import { status } from '../../src/repo/status.js';
import { withoutIdentity } from '../support/git-environment.js';
import { createRepo, initializedRepos, removeRepo, type Repo } from '../support/repo.js';

const initialized = initializedRepos();

const ENVIRONMENTS = 'workspaces/pagos/environments';
const COPY = `${ENVIRONMENTS}/prod [1].yaml`;

/** A copy made by hand of an environment, with the value of its secret written into it. */
const HELD =
    'id: prod\nname: Prod\nvariables:\n  - name: TOKEN\n    value: tok_1\n    enabled: true\n    secret: true\n';
const CLEAN = HELD.replace('tok_1', "''");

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

async function write(path: string, text: string, at = root): Promise<void> {
    await mkdir(dirname(join(at, path)), { recursive: true });
    await writeFile(join(at, path), text, 'utf8');
}

function history(at = root): Promise<string> {
    return run(['log', '-p', '--all'], at);
}

function lastFiles(): Promise<string> {
    return run(['show', '--name-only', '--pretty=format:'], root);
}

describe('a file that holds the value of a secret', () => {
    /** `prod 1.yaml` is what `prod [1].yaml` would match were its name read as a pattern. */
    it('is left out of a commit of its folder, and the rest goes', async () => {
        await write(COPY, HELD);
        await write(`${ENVIRONMENTS}/prod 1.yaml`, CLEAN);

        await expect(commitPaths(root, ['workspaces'], 'import')).resolves.toBe(true);

        expect(await lastFiles()).toBe(`${ENVIRONMENTS}/prod 1.yaml`);
        expect((await status(root)).untracked).toEqual([COPY]);
        expect(await readFile(join(root, COPY), 'utf8')).toBe(HELD);
    });

    it('makes no commit when it is all there was to save', async () => {
        const before = await history();

        await write(COPY, HELD);

        await expect(commitPaths(root, [COPY], 'update')).resolves.toBe(false);
        expect(await history()).toBe(before);
        expect((await status(root)).staged).toEqual([]);
    });

    it('keeps its next edit out when the history holds an earlier one', async () => {
        await write(COPY, CLEAN);
        await commitPaths(root, [COPY], 'add copy');
        await write(COPY, HELD);
        await write('notes.txt', 'hola\n');

        await expect(commitPaths(root, [COPY, 'notes.txt'], 'update')).resolves.toBe(true);

        expect(await lastFiles()).toBe('notes.txt');
        expect(await history()).not.toContain('tok_1');
        expect((await status(root)).unstaged).toEqual([COPY]);
    });

    it('does not stop the removal of one the history holds', async () => {
        await write(COPY, CLEAN);
        await commitPaths(root, [COPY], 'add copy');
        await rm(join(root, COPY));

        await expect(commitPaths(root, [COPY], 'delete')).resolves.toBe(true);
        expect((await status(root)).clean).toBe(true);
    });

    it('is left out of the whole tree saved at once', async () => {
        await write('globals.yaml.bak', HELD);
        await write('notes.txt', 'hola\n');

        await commitAll(root, 'sweep');

        expect(await lastFiles()).toBe('notes.txt');
        expect((await status(root)).untracked).toEqual(['globals.yaml.bak']);
    });

    it('makes no commit of the whole tree when nothing else changed', async () => {
        const before = await history();

        await write('globals copy.yaml', HELD);

        await commitAll(root, 'sweep');

        expect(await history()).toBe(before);
    });

    it('stays out of the first commit of a folder that is adopted with one', async () => {
        const adopted = await createRepo();

        await write(COPY, HELD, adopted.root);

        await initRepo(adopted.root);

        expect(await history(adopted.root)).not.toContain('tok_1');
        expect((await status(adopted.root)).untracked).toEqual([COPY]);
        await removeRepo(adopted);
    });

    it('is picked out of many files', async () => {
        const clean = Array.from({ length: 12 }, (_, index) => `n${String(index)}.txt`);

        for (const file of clean) {
            await write(file, 'a\n');
        }

        await write(COPY, HELD);

        await expect(holdingSecrets(root, [...clean, COPY])).resolves.toEqual([COPY]);
    });
});
