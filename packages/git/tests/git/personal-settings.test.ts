import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run } from '../../src/git/run.js';
import { commitPaths } from '../../src/repo/commit-paths.js';
import { initRepo } from '../../src/repo/init-repo.js';
import { withFixedIdentity } from '../support/git-environment.js';

let base = '';
let root = '';

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-git-'));
    root = join(base, 'work');
    await mkdir(join(root, 'docs'), { recursive: true });
    await mkdir(join(base, 'config', 'git'), { recursive: true });
    withFixedIdentity();
    vi.stubEnv('GIT_CONFIG_SYSTEM', join(base, 'no-system-config'));
    vi.stubEnv('GIT_CONFIG_GLOBAL', join(base, 'gitconfig'));
    vi.stubEnv('XDG_CONFIG_HOME', join(base, 'config'));
});

afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(base, { recursive: true, maxRetries: 10, force: true });
});

/** The repo of Mandor, after the person's own settings were written around it. */
async function committed(paths: Record<string, string>): Promise<string> {
    await initRepo(root);

    for (const [path, text] of Object.entries(paths)) {
        await writeFile(join(root, path), text, 'utf8');
    }

    await commitPaths(root, Object.keys(paths), 'update notes');

    return run(['ls-tree', '-r', '--name-only', 'HEAD', '--', ...Object.keys(paths)], root);
}

/** What the person set up for their own repos is theirs; a commit of Mandor takes all the work. */
describe('the personal settings of git and the commits of Mandor', () => {
    it('commits what a global file of excludes ignores', async () => {
        const ignored = join(base, 'global-ignore');

        await writeFile(ignored, 'docs/\n*.bak\n', 'utf8');
        await writeFile(
            join(base, 'gitconfig'),
            `[core]\n\texcludesFile = ${ignored.replaceAll('\\', '/')}\n`,
            'utf8',
        );

        await expect(committed({ 'docs/n.md': '# n\n', 'x.bak': 'x\n' })).resolves.toBe(
            'docs/n.md\nx.bak',
        );
    });

    it('commits what the default file of excludes ignores', async () => {
        await writeFile(join(base, 'config', 'git', 'ignore'), 'docs/\n', 'utf8');

        await expect(committed({ 'docs/n.md': '# n\n' })).resolves.toBe('docs/n.md');
    });

    it('commits a file with CRLF when the person checks line endings', async () => {
        await writeFile(
            join(base, 'gitconfig'),
            '[core]\n\tautocrlf = input\n\tsafecrlf = true\n',
            'utf8',
        );

        await expect(committed({ 'docs/n.md': 'a\r\nb\r\n' })).resolves.toBe('docs/n.md');
    });
});
