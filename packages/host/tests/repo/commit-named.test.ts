import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { describe, expect, it } from 'vitest';

import { commitNamed, commitTaken } from '../../src/repo/commit-named.js';
import { outsideChange } from '../../src/repo/outside-changes.js';
import { tempRepo } from './support/temp-repo.js';

const repo = tempRepo();

describe('a commit named by what it holds', () => {
    it('says the one path, or how many', async () => {
        await repo.write('a.txt', 'a\n');
        await commitNamed(repo.root(), ['a.txt'], outsideChange);
        await repo.write('b.txt', 'b\n');
        await repo.write('c.txt', 'c\n');
        await commitNamed(repo.root(), ['b.txt', 'c.txt'], outsideChange);

        expect(await repo.subjects()).toEqual(['update 2 files', 'update a.txt', 'init repo']);
    });

    it('commits what git takes of a list it refused and answers the rest', async () => {
        await repo.write('a.txt', 'a\n');
        await promisify(execFile)('git', ['init', '-q', join(repo.root(), 'nested')]);

        await expect(
            commitTaken(repo.root(), ['a.txt', 'nested/'], outsideChange),
        ).resolves.toEqual(['nested/']);
        expect(await repo.subjects()).toEqual(['update a.txt', 'init repo']);
    });

    it('answers the whole list when git takes none of it apart from the rest', async () => {
        await repo.write('a.txt', 'a\n');

        await expect(commitTaken(repo.root(), ['a.txt'], outsideChange)).resolves.toEqual([
            'a.txt',
        ]);
        expect(await repo.subjects()).toEqual(['init repo']);
    });
});
