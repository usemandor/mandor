import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { knownRepos, type RepoAsk } from '../../../src/repos/known-repos.js';
import { NoOriginError } from '../../../src/repos/no-origin-error.js';
import { rememberIn } from '../support/cli-fixture.js';

let appData: string;

function ask(fields: Partial<RepoAsk>): RepoAsk {
    return { appData, apps: ['request', 'realtime'], repos: [], origin: null, ...fields };
}

async function repoFolder(name: string): Promise<string> {
    const root = join(appData, name);

    await mkdir(root, { recursive: true });
    await writeRepoTree(root, 'Demo');

    return root;
}

async function remember(app: string, id: string, name: string): Promise<void> {
    await rememberIn(join(appData, '@mandor', app), {
        id,
        name,
        kind: 'local',
        root: join('repos', id),
    });
}

beforeEach(async () => {
    appData = await mkdtemp(join(tmpdir(), 'mandor-cli-repos-'));
});

afterEach(async () => {
    await rm(appData, { recursive: true, maxRetries: 10, force: true });
});

describe('the repos a command reads', () => {
    it('reads the origins each app of this machine remembers, which commit what is written', async () => {
        await remember('sync', 'local', 'Local');
        await remember('async', 'work', 'Work');

        await expect(knownRepos(ask({}))).resolves.toEqual([
            { origin: 'Local', id: 'local', root: join('repos', 'local'), commits: true },
            { origin: 'Work', id: 'work', root: join('repos', 'work'), commits: true },
        ]);
        await expect(knownRepos(ask({ apps: ['realtime'] }))).resolves.toHaveLength(1);
    });

    it('keeps only the origin named with --origin, and lists the names when none is', async () => {
        await remember('sync', 'local', 'Local');
        await remember('sync', 'work', 'Work');

        await expect(knownRepos(ask({ origin: 'Work' }))).resolves.toEqual([
            { origin: 'Work', id: 'work', root: join('repos', 'work'), commits: true },
        ]);
        await expect(knownRepos(ask({ origin: 'Home' }))).rejects.toThrow(
            'No origin is named "Home". The origins here: Local, Work.',
        );
    });

    it('reads the folders handed with --repo instead, and leaves their git to whoever runs it', async () => {
        const dir = await repoFolder('repo');

        await expect(knownRepos(ask({ repos: [dir] }))).resolves.toEqual([
            { origin: dir, id: resolve(dir), root: resolve(dir), commits: false },
        ]);
    });

    /** A typo would otherwise read as an origin with nothing in it, and exit as if all went well. */
    it('refuses a folder of --repo that holds no repo, naming it', async () => {
        const dir = join(appData, 'no-such-repo');
        const found = knownRepos(ask({ repos: [await repoFolder('repo'), dir] }));

        await expect(found).rejects.toThrow(UsageError);
        await expect(found).rejects.toThrow(`"${dir}"`);
    });

    it('reads a folder written twice once', async () => {
        const dir = await repoFolder('repo');

        await expect(knownRepos(ask({ repos: [dir, `${dir}/.`] }))).resolves.toEqual([
            { origin: dir, id: resolve(dir), root: resolve(dir), commits: false },
        ]);
    });

    it('refuses --repo with --origin', async () => {
        await expect(knownRepos(ask({ repos: ['a'], origin: 'Local' }))).rejects.toThrow(
            UsageError,
        );
    });

    it('tells how to start when this machine knows no origin yet', async () => {
        const found = knownRepos(ask({}));

        await expect(found).rejects.toThrow(NoOriginError);
        await expect(found).rejects.toThrow(
            'Mandor has no origin on this machine yet. Open Mandor once, or pass --repo <dir>.',
        );
    });
});
