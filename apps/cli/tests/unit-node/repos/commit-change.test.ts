import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { initRepo } from '@mandor/git';
import { createWorkspace, workspaceDir, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { commitChange } from '../../../src/repos/commit-change.js';
import type { KnownRepo } from '../../../src/repos/known-repos.js';

const FOLDER = 'workspaces/payments';

let root: string;
let origin: KnownRepo;

function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-commit-change-'));
    origin = { origin: 'Local', id: 'local', root, commits: true };

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

const IMPORT = { kind: 'import-document', name: 'Shop' } as const;

/** What an import leaves on disk, and an edit of somebody else beside it. */
async function writeImportAndNeighbour(): Promise<void> {
    await writeFile(join(workspaceDir(root, 'payments'), 'imported.yaml'), 'name: x\n');
    await writeFile(join(root, 'neighbour.txt'), 'mine\n');
}

describe('saving a change in the history of its origin', () => {
    it('commits the paths it is handed alone, with the words the app gives the change', async () => {
        await initRepo(root);
        await writeImportAndNeighbour();

        await expect(commitChange(origin, [FOLDER], IMPORT)).resolves.toEqual({
            committed: true,
        });
        expect(git('log', '-1', '--format=%s')).toContain('import document');
        expect(git('log', '-1', '--format=%s')).toContain('Shop');
        expect(git('status', '--porcelain')).toBe('?? neighbour.txt');
    });

    it('makes no commit when the change left nothing to save', async () => {
        await initRepo(root);

        await expect(commitChange(origin, [FOLDER], IMPORT)).resolves.toEqual({
            committed: false,
        });
    });

    /** Git in a folder handed with --repo belongs to whoever runs the CLI, as the job of a CI. */
    it('leaves a folder handed with --repo as it is', async () => {
        await initRepo(root);
        await writeImportAndNeighbour();

        await expect(
            commitChange({ ...origin, commits: false }, [FOLDER], IMPORT),
        ).resolves.toEqual({
            committed: false,
        });
        expect(git('status', '--porcelain')).toContain('imported.yaml');
    });

    it('tells, without failing, an origin that keeps no history', async () => {
        await writeImportAndNeighbour();

        await expect(commitChange(origin, [FOLDER], IMPORT)).resolves.toEqual({
            committed: false,
            error: 'the origin keeps no history',
        });
    });

    /** The likeliest refusal: the app open and saving, which holds the lock of git for a moment. */
    it('tells what git said when it refused, and the files stay written', async () => {
        await initRepo(root);
        await writeImportAndNeighbour();
        await writeFile(join(root, '.git', 'index.lock'), '');

        const outcome = await commitChange(origin, [FOLDER], IMPORT);

        expect(outcome.committed).toBe(false);
        expect(outcome.error).toContain('index.lock');
    });
});

describe('a change that sits beside a value typed into a secret', () => {
    /** An import saves the whole workspace: an environment edited by hand travels with it. */
    it('leaves that file out of the commit and takes the rest', async () => {
        await initRepo(root);
        await writeImportAndNeighbour();
        const environment = join(workspaceDir(root, 'payments'), 'environments', 'dev.yaml');

        await mkdir(dirname(environment), { recursive: true });
        await writeFile(
            environment,
            'id: dev\nname: Dev\nvariables:\n  - name: TOKEN\n    value: hunter-two\n    enabled: true\n    secret: true\n',
        );

        await expect(commitChange(origin, [FOLDER], IMPORT)).resolves.toEqual({
            committed: true,
        });
        expect(git('log', '-p')).not.toContain('hunter-two');
        expect(git('show', '--stat', '--format=', 'HEAD')).toContain('imported.yaml');
        expect(git('status', '--porcelain', '--untracked-files=all')).toContain('dev.yaml');
    });
});
