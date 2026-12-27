import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { commitAll, headCommit } from '@mandor/git';
import type { ChangedEntity } from '@mandor/schema';
import { describe, expect, it, vi } from 'vitest';

import { flushCommits } from '../../src/repo/commit-scheduler.js';
import { rememberText } from '../../src/repo/known-texts.js';
import { missedChangesOf } from '../../src/repo/missed-changes.js';
import { runtimeOrigin, tempRepo } from './support/temp-repo.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();

const FOLDER = 'workspaces/pagos';
const FILE = `${FOLDER}/workspace.yaml`;
const PROD = `${FOLDER}/environments/prod.yaml`;
const WORKSPACE: ChangedEntity = { area: 'workspace', workspaceId: 'pagos' };
const ENVIRONMENT: ChangedEntity = { area: 'environment', workspaceId: 'pagos', id: 'prod' };

type Rescan = { run: () => Promise<void>; pushes: ChangedEntity[][] };

/** A repo open since now, with the changes told to its window. */
function opened(): Rescan {
    const { userDataDir, id } = runtimeOrigin(repo);
    const pushes: ChangedEntity[][] = [];
    const run = missedChangesOf(
        repo.root(),
        (entities) => pushes.push(entities),
        { userDataDir, repo: id },
        headCommit(repo.root()),
    );

    return { run, pushes };
}

/** Every line that ever reached the history. */
async function history(): Promise<string> {
    const { stdout } = await promisify(execFile)('git', ['log', '-p'], { cwd: repo.root() });

    return stdout;
}

async function seed(): Promise<void> {
    await mkdir(join(repo.root(), FOLDER, 'environments'), { recursive: true });
    await repo.write(FILE, 'name: Pagos\n');
    await repo.write(PROD, 'name: Prod\n');
    await commitAll(repo.root(), 'seed');
}

describe('looking at the repo again after the watch lost events', () => {
    it('gives the history and the window what nobody heard of, deletions too', async () => {
        await seed();

        const { run, pushes } = opened();

        await repo.write(FILE, 'name: Otro\n');
        await rm(join(repo.root(), PROD));
        await run();
        await flushCommits(repo.root());

        expect(pushes).toEqual([expect.arrayContaining([WORKSPACE, ENVIRONMENT])]);
        expect(await repo.subjects()).toEqual(['update 2 files', 'seed', 'init repo']);
        expect(await repo.dirty()).toBe('');
    });

    it('tells the window what whoever wrote it committed already, and commits nothing', async () => {
        await seed();

        const { run, pushes } = opened();

        await repo.write(FILE, 'name: Otro\n');
        await rm(join(repo.root(), PROD));
        await commitAll(repo.root(), 'by another program');
        await run();
        await flushCommits(repo.root());

        expect(pushes).toEqual([expect.arrayContaining([WORKSPACE, ENVIRONMENT])]);
        expect(await repo.subjects()).toEqual(['by another program', 'seed', 'init repo']);
    });

    it('looks only from where the last look left off', async () => {
        await seed();

        const { run, pushes } = opened();

        await repo.write(FILE, 'name: Otro\n');
        await commitAll(repo.root(), 'by another program');
        await run();
        await run();

        expect(pushes).toEqual([[WORKSPACE]]);
    });

    it('stays quiet about what the app noted, and about the temporary of a write', async () => {
        const temporary = `${FOLDER}/.0f8e2a6c-1b2d-4c3e-9f4a-5b6c7d8e9f0a.tmp`;

        await seed();

        const { run, pushes } = opened();

        await repo.write(FILE, 'name: Mío\n');
        rememberText(repo.root(), FILE, 'name: Mío\n');
        await repo.write(temporary, 'name: Pa');
        await run();
        await flushCommits(repo.root());

        expect(pushes).toEqual([]);
        expect(await readFile(join(repo.root(), temporary), 'utf8')).toBe('name: Pa');
    });

    it('takes a value typed into a secret out of the file before it reaches the history', async () => {
        await seed();

        const { run } = opened();

        await mkdir(runtimeOrigin(repo).userDataDir, { recursive: true });
        await writeFile(
            join(repo.root(), PROD),
            'id: prod\nname: Prod\nvariables:\n  - name: TOKEN\n    value: tok_1\n    enabled: true\n    secret: true\n',
            'utf8',
        );
        await run();
        await flushCommits(repo.root());

        expect(await readFile(join(repo.root(), PROD), 'utf8')).not.toContain('tok_1');
        expect(await history()).not.toContain('tok_1');
    });

    it('rejects when the repo cannot be looked at, for its caller to say', async () => {
        const { run } = opened();

        await rm(join(repo.root(), '.git'), { recursive: true, force: true, maxRetries: 10 });

        await expect(run()).rejects.toThrow();
    });
});
