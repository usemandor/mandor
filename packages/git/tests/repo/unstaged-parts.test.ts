import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { commitAll } from '../../src/repo/commit-all.js';
import { pathsOf } from '../../src/repo/paths-of.js';
import { stageFiles } from '../../src/repo/stage-files.js';
import { unstagedParts } from '../../src/repo/unstaged-parts.js';
import { withoutIdentity } from '../support/git-environment.js';
import { initializedRepos, removeRepo, type Repo } from '../support/repo.js';

const initialized = initializedRepos();

let repo: Repo;
let root: string;

beforeEach(async () => {
    repo = await initialized();
    root = repo.root;

    withoutIdentity();
    await mkdir(join(root, 'folder'));
});

afterEach(async () => {
    await removeRepo(repo);
});

function write(path: string, text: string): Promise<void> {
    return writeFile(join(root, path), text, 'utf8');
}

async function staged(): Promise<string[]> {
    // A file gone and a new one with its text would come as one that moved.
    return pathsOf(await run(['diff', '--cached', '--name-only', '--no-renames', '-z'], root));
}

describe('what a place holds and the index does not', () => {
    it('is what is new, changed or gone under it, and nothing outside', async () => {
        await write('folder/changed.yaml', 'name: uno\n');
        await write('folder/gone.yaml', 'name: uno\n');
        await write('folder/same.yaml', 'name: uno\n');
        await commitAll(root, 'create folder folder');
        await write('folder/changed.yaml', 'name: dos y medio\n');
        await rm(join(root, 'folder/gone.yaml'));
        await write('folder/new.yaml', 'name: uno\n');
        await write('outside.yaml', 'name: uno\n');

        const parts = await unstagedParts(root, ['folder']);

        expect(parts.flat().toSorted()).toEqual([
            'folder/changed.yaml',
            'folder/gone.yaml',
            'folder/new.yaml',
        ]);

        for (const part of parts) {
            await stageFiles(root, part);
        }

        await expect(unstagedParts(root, ['folder'])).resolves.toEqual([]);
        expect((await staged()).toSorted()).toEqual(parts.flat().toSorted());
    });

    /** Git reads no place at all as the whole tree. */
    it('is nothing when no place is named', async () => {
        await write('outside.yaml', 'name: uno\n');

        await expect(unstagedParts(root, [])).resolves.toEqual([]);
    });
});
