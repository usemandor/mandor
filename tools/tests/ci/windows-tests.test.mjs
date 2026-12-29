import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { windowsTestFolders } from '../../ci/windows-tests.mjs';

const ROOT = join(import.meta.dirname, '..', '..', '..');

/** A package of one source file, with what its manifest depends on. */
async function packageAt(root, name, source, dependencies = {}) {
    const dir = join(root, 'packages', name);

    await mkdir(join(dir, 'src', 'deep'), { recursive: true });
    await writeFile(
        join(dir, 'package.json'),
        JSON.stringify({ name: `@mandor/${name}`, dependencies }),
    );
    await writeFile(join(dir, 'src', 'deep', 'index.ts'), source);
}

describe('the node tests Windows repeats (windowsTestFolders)', () => {
    let root = '';

    beforeAll(async () => {
        root = await mkdtemp(join(tmpdir(), 'mandor-windows-tests-'));
        await packageAt(root, 'files', "import { readFile } from 'node:fs/promises';\n");
        await packageAt(root, 'children', "const run = await import('child_process');\n");
        await packageAt(root, 'platform', 'export const here = process.platform;\n');
        await packageAt(root, 'rules', "export const name = 'fs';\n");
        await packageAt(root, 'longer', 'export const one = 1;\n', { '@mandor/files': '*' });
        await packageAt(root, 'longest', 'export const two = 2;\n', { '@mandor/longer': '*' });
        await packageAt(root, 'screen', 'export const path = 1;\n', {
            react: '*',
            '@mandor/files': '*',
        });
    });

    afterAll(async () => {
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    });

    it('takes what reads the system, and what is built on it, at any depth', () => {
        expect(windowsTestFolders(root)).toEqual([
            'apps/',
            'tools/',
            'packages/children/',
            'packages/files/',
            'packages/longer/',
            'packages/longest/',
            'packages/platform/',
        ]);
    });

    /** The list the workflow gets from this repository: the disk, the processes and the sockets. */
    it('names, for this repository, what touches the disk and leaves the pure rules to Linux', () => {
        const folders = windowsTestFolders(ROOT);

        for (const name of ['git', 'host', 'store-fs', 'runner', 'transport-sync']) {
            expect(folders).toContain(`packages/${name}/`);
        }

        for (const name of ['schema', 'merge', 'validate', 'vars', 'ui']) {
            expect(folders).not.toContain(`packages/${name}/`);
        }
    });

    /** The workflow splices what the script prints into the command of vitest. */
    it('prints the folders on one line when run', () => {
        const run = spawnSync(process.execPath, ['tools/ci/windows-tests.mjs'], {
            cwd: ROOT,
            encoding: 'utf8',
        });

        expect(run.stdout).toBe(`${windowsTestFolders(ROOT).join(' ')}\n`);
    });
});
