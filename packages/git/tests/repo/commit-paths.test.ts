import { execFile } from 'node:child_process';
import { chmod, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { commitAll } from '../../src/repo/commit-all.js';
import { commitPaths } from '../../src/repo/commit-paths.js';
import { pathsOf } from '../../src/repo/paths-of.js';
import { status } from '../../src/repo/status.js';
import { withoutIdentity } from '../support/git-environment.js';
import { initializedRepos, removeRepo, type Repo } from '../support/repo.js';

const initialized = initializedRepos();
const exec = promisify(execFile);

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

function lastCommit(format: string): Promise<string> {
    return run(['log', '-1', `--pretty=${format}`], root);
}

function commitCount(): Promise<string> {
    return run(['rev-list', '--count', 'HEAD'], root);
}

function write(path: string, text: string): Promise<void> {
    return writeFile(join(root, path), text, 'utf8');
}

describe('committing only the paths a write touched', () => {
    /** A signer that fails or a hook that refuses would otherwise keep every commit out for good. */
    it('commits unsigned and without hooks, whatever the config of the person asks for', async () => {
        const hooks = join(repo.base, 'hooks');

        await mkdir(hooks);
        await writeFile(join(hooks, 'pre-commit'), '#!/bin/sh\nexit 1\n', 'utf8');
        await chmod(join(hooks, 'pre-commit'), 0o755);
        // Written with git itself: simple-git refuses to set where hooks or the signer live.
        await exec('git', ['config', 'core.hooksPath', hooks], { cwd: root });
        await exec('git', ['config', 'commit.gpgSign', 'true'], { cwd: root });
        await exec('git', ['config', 'gpg.program', join(repo.base, 'no-such-signer')], {
            cwd: root,
        });
        await write('mine.yaml', 'name: mio\n');

        await expect(commitPaths(root, ['mine.yaml'], 'update item mine')).resolves.toBe(true);
        expect(await lastCommit('%s %G?')).toBe('update item mine N');
    });

    /** The point of the pathspec: a neighbour mid-edit must not ride along under this message. */
    it('leaves out a dirty file that was not asked for', async () => {
        await write('mine.yaml', 'name: mio\n');
        await write('theirs.yaml', 'name: ajeno\n');

        const committed = await commitPaths(root, ['mine.yaml'], 'update item mine');

        expect(committed).toBe(true);
        expect((await status(root)).untracked).toEqual(['theirs.yaml']);
        expect(await run(['show', '--name-only', '--pretty=format:'], root)).toBe('mine.yaml');
    });

    it('records the message it was given', async () => {
        await write('mine.yaml', 'name: mio\n');

        await commitPaths(root, ['mine.yaml'], 'update item mine');

        expect(await lastCommit('%s')).toBe('update item mine');
    });

    it('commits a change to a file the history already holds', async () => {
        await write('mine.yaml', 'name: uno\n');
        await commitAll(root, 'create item mine');
        await write('mine.yaml', 'name: dos\n');

        expect(await commitPaths(root, ['mine.yaml'], 'update item mine')).toBe(true);
        expect((await status(root)).clean).toBe(true);
    });

    it('commits a deletion', async () => {
        await write('mine.yaml', 'name: uno\n');
        await commitAll(root, 'create item mine');
        await rm(join(root, 'mine.yaml'));

        expect(await commitPaths(root, ['mine.yaml'], 'delete item mine')).toBe(true);
        expect((await status(root)).clean).toBe(true);
    });

    it('commits a whole folder named by one path', async () => {
        await mkdir(join(root, 'folder'));
        await write('folder/one.yaml', 'name: uno\n');
        await write('folder/two.yaml', 'name: dos\n');

        await commitPaths(root, ['folder'], 'create folder folder');

        expect((await status(root)).clean).toBe(true);
    });

    it.each(['.', 'folder/', './folder'])('commits a folder written as %s', async (place) => {
        await mkdir(join(root, 'folder'));
        await write('folder/one.yaml', 'name: uno\n');

        await expect(commitPaths(root, [place], 'create folder')).resolves.toBe(true);
        expect((await status(root)).clean).toBe(true);
    });

    /** A moved item hands over two paths and one of them is gone: git must not choke on it. */
    it('skips a path seen neither on disk nor in the history', async () => {
        await write('mine.yaml', 'name: mio\n');

        const committed = await commitPaths(root, ['never-existed.yaml', 'mine.yaml'], 'm');

        expect(committed).toBe(true);
        expect((await status(root)).clean).toBe(true);
    });

    it('commits nothing when no path survives the filter', async () => {
        const before = await commitCount();

        expect(await commitPaths(root, ['never-existed.yaml'], 'update item mine')).toBe(false);
        expect(await commitCount()).toBe(before);
    });

    /** A save that changed nothing must not leave a commit saying it did. */
    it('commits nothing when the paths did not change', async () => {
        await write('mine.yaml', 'name: uno\n');
        await commitAll(root, 'create item mine');

        const before = await commitCount();

        expect(await commitPaths(root, ['mine.yaml'], 'update item mine')).toBe(false);
        expect(await commitCount()).toBe(before);
    });

    /** One by one they are more than a command line of Windows holds. */
    it('commits as many paths as it is given, and nothing else', async () => {
        const names = Array.from(
            { length: 300 },
            (_, at) => `${String(at).padStart(150, '0')}.yaml`,
        );

        await Promise.all(names.map((name) => write(name, `name: ${name}\n`)));
        await write('theirs.yaml', 'name: ajeno\n');
        await run(['add', '--', 'theirs.yaml'], root);

        expect(await commitPaths(root, names, 'import document api')).toBe(true);
        expect(pathsOf(await run(['show', '--name-only', '--pretty=', '-z'], root))).toEqual(names);
        expect(await status(root)).toMatchObject({ staged: ['theirs.yaml'], untracked: [] });
        expect(await commitPaths(root, names, 'import document api')).toBe(false);
    });

    it('reads a name that opens with a dash as a path', async () => {
        await write('-odd.yaml', 'name: raro\n');

        expect(await commitPaths(root, ['-odd.yaml'], 'update item odd')).toBe(true);
        expect((await status(root)).clean).toBe(true);
    });

    it('commits with the identity of the repo when the machine has none', async () => {
        await write('mine.yaml', 'name: mio\n');

        await commitPaths(root, ['mine.yaml'], 'update item mine');

        expect(await lastCommit('%an <%ae>')).toBe('Mandor <mandor@localhost>');
    });

    /** The app, the command line and an agent commit in the same repo, each from its own process. */
    it('lands every one of the writers that ask at once, each in a commit of its own', async () => {
        const names = Array.from({ length: 8 }, (_, at) => `${String(at)}.yaml`);

        await write('first.yaml', 'name: uno\n');
        await commitAll(root, 'first');

        const before = Number(await commitCount());

        await Promise.all(names.map((name) => write(name, `name: ${name}\n`)));

        const landed = await Promise.all(names.map((name) => commitPaths(root, [name], name)));

        expect(landed).toEqual(names.map(() => true));
        expect(Number(await commitCount())).toBe(before + names.length);
    });

    it('waits for a writer that holds the index, and then saves', async () => {
        const lock = join(root, '.git', 'index.lock');

        await write('mine.yaml', 'name: mio\n');
        await writeFile(lock, '', 'utf8');

        const saving = commitPaths(root, ['mine.yaml'], 'update item mine');

        // timing-policy: how long the other writer holds the index is what is under test.
        await setTimeout(60);
        await rm(lock);

        await expect(saving).resolves.toBe(true);
        expect((await status(root)).clean).toBe(true);
    });

    it('makes one commit of a change two writers ask to save at once', async () => {
        await write('mine.yaml', 'name: uno\n');
        await commitAll(root, 'first');
        await write('mine.yaml', 'name: dos\n');

        const before = Number(await commitCount());
        const landed = await Promise.all([
            commitPaths(root, ['mine.yaml'], 'update item mine'),
            commitPaths(root, ['mine.yaml'], 'update item mine'),
        ]);

        expect(landed.filter(Boolean)).toHaveLength(1);
        expect(Number(await commitCount())).toBe(before + 1);
    });
});
