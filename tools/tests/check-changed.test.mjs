import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { changedFiles } from '../check-changed.mjs';

let root;

function git(...args) {
    execFileSync('git', args, { cwd: root, stdio: 'pipe' });
}

async function write(path, text = `export const path = '${path}';\n`) {
    await mkdir(join(root, path, '..'), { recursive: true });
    await writeFile(join(root, path), text);
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-check-'));
    git('init', '--quiet');
    git('config', 'user.name', 'check');
    git('config', 'user.email', 'check@mandor.test');
    git('config', 'commit.gpgsign', 'false');
    await write('src/kept.ts');
    await write('src/gone.ts');
    await write('src/before.ts');
    await write('src/notes.md', 'notes\n');
    git('add', '.');
    git('commit', '--quiet', '-m', 'seed');
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the files a check with no arguments takes', () => {
    it('leaves out a file that was deleted', async () => {
        git('rm', '--quiet', 'src/gone.ts');
        await write('src/kept.ts', 'export const kept = 2;\n');

        expect(changedFiles(root)).toEqual(['src/kept.ts']);
    });

    it('takes a renamed file by its new name, and nothing of the old one', async () => {
        git('mv', 'src/before.ts', 'src/after.ts');
        await write('src/kept.ts', 'export const kept = 2;\n');

        expect(changedFiles(root).sort()).toEqual(['src/after.ts', 'src/kept.ts']);
    });

    it('takes every file of a folder git does not track yet, spaces in its name and all', async () => {
        await write('src/new folder/one.ts');
        await write('src/new folder/deep/two.tsx');
        await write('src/new folder/three.md', 'three\n');

        expect(changedFiles(root).sort()).toEqual([
            'src/new folder/deep/two.tsx',
            'src/new folder/one.ts',
        ]);
    });
});
