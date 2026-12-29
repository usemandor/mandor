import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initRepo } from '@mandor/git';
import { claimBatch, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { commitOwedWrites, oweWrite } from '../../../src/repos/owed-commits.js';

let root: string;

function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-owed-commits-'));

    await writeRepoTree(root, 'Demo');
    await initRepo(root);
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

describe('the writes the history is owed', () => {
    it('are kept where git never looks, and forgotten once saved or already saved', async () => {
        await writeFile(join(root, 'a.txt'), 'a\n');
        await oweWrite(root, 'add a', ['a.txt']);

        expect(git('status', '--porcelain')).toBe('?? a.txt');
        git('add', 'a.txt');
        git('commit', '-m', 'the app got there first');

        await commitOwedWrites(root);

        expect(git('log', '-1', '--format=%s')).toBe('the app got there first');
        await expect(readFile(join(root, '.mandor', 'owed-commits.json'))).rejects.toThrow(
            'ENOENT',
        );
    });

    it('leaves to a batch that runs what it wrote, and saves it once it ended', async () => {
        const release = await claimBatch(root, 'one');

        await writeFile(join(root, 'a.txt'), 'a\n');
        await oweWrite(root, 'add a', ['a.txt'], 'one');
        await commitOwedWrites(root);

        expect(git('status', '--porcelain')).toBe('?? a.txt');

        await release();
        await commitOwedWrites(root);

        expect(git('log', '-1', '--format=%s')).toBe('add a');
    });

    it('are not noted when nothing is pending under the places of the write', async () => {
        await oweWrite(root, 'nothing', ['a.txt']);

        await expect(readFile(join(root, '.mandor', 'owed-commits.json'))).rejects.toThrow(
            'ENOENT',
        );
    });
});
