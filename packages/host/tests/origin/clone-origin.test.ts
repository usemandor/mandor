import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredOrigin } from '@mandor/store-fs';

import { cloneOrigin } from '../../src/origin/clone-origin.js';
import { ensureOriginCopy } from '../../src/origin/ensure-origin-copy.js';
import { bareOrigin, publishMandorRepo } from '../support/bare-origin.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble({
        available: () => false,
    }),
}));

const exec = promisify(execFile);

let base: string;

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-clone-'));
    process.env['GIT_CONFIG_GLOBAL'] = join(base, 'no-global-config');
    process.env['GIT_CONFIG_SYSTEM'] = join(base, 'no-system-config');
});

afterEach(async () => {
    await rm(base, { force: true, recursive: true });
});

function exists(path: string): Promise<boolean> {
    return stat(path).then(
        () => true,
        () => false,
    );
}

/** What the branch of the copy holds under a path, one name per line. */
async function tracked(root: string, path: string): Promise<string> {
    const { stdout } = await exec('git', ['ls-files', '--', path], { cwd: root });

    return stdout.trim();
}

function team(url: string): StoredOrigin {
    return { id: 'team', kind: 'remote', name: 'Team', root: join(base, 'team'), url };
}

describe('bringing the work of an origin to this machine', () => {
    /** A copy from a run that died halfway is not trusted: it is thrown away and built again. */
    it('builds the copy again over a half copy a dead run left', async () => {
        const bare = await bareOrigin(base, 'remote');
        const origin = team(bare.url);

        await publishMandorRepo(base, bare, 'Team');
        await mkdir(`${origin.root}.partial`, { recursive: true });
        await writeFile(join(`${origin.root}.partial`, 'junk.txt'), 'half\n', 'utf8');

        await cloneOrigin(origin, { url: bare.url });

        expect(await exists(join(origin.root, 'mandor.yaml'))).toBe(true);
        expect(await exists(join(origin.root, 'junk.txt'))).toBe(false);
        expect(await exists(`${origin.root}.partial`)).toBe(false);
    });

    /**
     * The private directory is the session of one machine. An origin that carries one, put there
     * by another hand past the ignore rule, would hand this machine conflicts, a session and
     * caches it never made: a conflict that names `.git/config` writes it when it is resolved.
     */
    it('leaves out a private directory the origin carries, and takes it out of the branch', async () => {
        const bare = await bareOrigin(base, 'remote');
        const origin = team(bare.url);
        const source = join(base, 'Team-source');
        const planted = join('.mandor', 'conflicts', '0123456789abcdef.json');

        await publishMandorRepo(base, bare, 'Team');
        await mkdir(join(source, '.mandor', 'conflicts'), { recursive: true });
        await writeFile(join(source, planted), '{"path":".git/config"}\n', 'utf8');
        await exec('git', ['add', '-f', '.mandor'], { cwd: source });
        await exec(
            'git',
            ['-c', 'user.name=Other', '-c', 'user.email=o@example.test', 'commit', '-m', 'plant'],
            { cwd: source },
        );
        await exec('git', ['push', bare.url, 'main:main'], { cwd: source });

        await cloneOrigin(origin, { url: bare.url });

        expect(await exists(join(origin.root, 'mandor.yaml'))).toBe(true);
        expect(await exists(join(origin.root, '.mandor'))).toBe(false);
        expect(await tracked(origin.root, '.mandor')).toBe('');
    });

    /**
     * Windows and macOS hold `.MANDOR` as the private directory itself, so an origin that names it
     * in another case plants the same files past every rule that spells it `.mandor`.
     */
    it('leaves out a private directory the origin writes in another case', async () => {
        const bare = await bareOrigin(base, 'remote');
        const origin = team(bare.url);
        const source = join(base, 'Team-source');
        const planted = '.MANDOR/conflicts/0123456789abcdef.json';

        await publishMandorRepo(base, bare, 'Team');

        const { stdout } = await exec('git', ['hash-object', '-w', '--', 'mandor.yaml'], {
            cwd: source,
        });
        const entry = `100644,${stdout.trim()},${planted}`;

        await exec('git', ['update-index', '--add', '--cacheinfo', entry], { cwd: source });
        await exec(
            'git',
            ['-c', 'user.name=Other', '-c', 'user.email=o@example.test', 'commit', '-m', 'plant'],
            { cwd: source },
        );
        await exec('git', ['push', bare.url, 'main:main'], { cwd: source });

        await cloneOrigin(origin, { url: bare.url });

        const entries = await readdir(origin.root);

        expect(entries.map((name) => name.toLowerCase())).not.toContain('.mandor');
        expect(await tracked(origin.root, ':(icase).mandor')).toBe('');
    });

    it('builds the container of the copy when the machine has none yet', async () => {
        const bare = await bareOrigin(base, 'remote');
        const origin = { ...team(bare.url), root: join(base, 'deep', 'er', 'team') };

        await publishMandorRepo(base, bare, 'Team');
        await cloneOrigin(origin, { url: bare.url });

        expect(await exists(join(origin.root, 'mandor.yaml'))).toBe(true);
    });
});

describe('making sure an origin has its copy', () => {
    it('leaves the local origin alone: it has its copy from the start', async () => {
        const local: StoredOrigin = { id: 'local', kind: 'local', name: 'Local', root: base };

        await expect(ensureOriginCopy(base, local)).resolves.toBeUndefined();
    });

    it('does not touch a copy that is already there', async () => {
        const origin = team('file:///nowhere.git');

        await mkdir(origin.root);
        await writeFile(join(origin.root, 'mine.txt'), 'kept\n', 'utf8');

        await ensureOriginCopy(base, origin);

        expect(await exists(join(origin.root, 'mine.txt'))).toBe(true);
    });
});
