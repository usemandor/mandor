import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { initRepo } from '@mandor/git';
import { writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { KnownRepo } from '../../../src/repos/known-repos.js';
import { savedWrite } from '../../../src/repos/saved-write.js';

// A refused write tries the held lock again after waits that add up to a second and a half.
// Nothing here lets go of it meanwhile, so each try is made and none is waited for.
vi.mock('node:timers/promises', async (original) => ({
    ...(await original<object>()),
    setTimeout: () => Promise.resolve(),
}));

const FOLDER = 'workspaces/payments';

let root: string;
let origin: KnownRepo;

function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

/** The subjects of the commits past the first one, oldest first. */
function subjects(): string[] {
    return git('log', '--reverse', '--format=%s').split('\n').slice(1);
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-saved-write-'));
    origin = { origin: 'Local', id: 'local', root, commits: true };

    await writeRepoTree(root, 'Demo');
    await initRepo(root);
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

async function write(path: string, text: string): Promise<void> {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
}

/** A write of the CLI: what it leaves on disk, under the folder of the workspace. */
function saved(name: string, files: Record<string, string | null>) {
    return savedWrite(origin, {
        paths: [FOLDER],
        change: () => ({ kind: 'create-item', name }),
        work: async () => {
            for (const [file, text] of Object.entries(files)) {
                await (text === null
                    ? rm(join(root, FOLDER, file))
                    : write(`${FOLDER}/${file}`, text));
            }
        },
    });
}

/** A write that names its one file, as the write of a request does. */
function savedFile(name: string) {
    return savedWrite(origin, {
        paths: [`${FOLDER}/${name}.yaml`],
        change: () => ({ kind: 'create-item', name }),
        work: () => write(`${FOLDER}/${name}.yaml`, `${name}\n`),
    });
}

/** The lock another git holds: the app saving, or one that died holding it. */
async function lock(): Promise<() => Promise<void>> {
    const held = join(root, '.git', 'index.lock');

    await writeFile(held, '');

    return () => rm(held);
}

describe('a write of the CLI that git refused to save', () => {
    it('goes to the history with the next write that is saved, under its own words', async () => {
        const release = await lock();
        const refused = await saved('one', { 'one.yaml': 'a\n' });

        await release();

        await saved('two', { 'two.yaml': 'b\n' });

        expect(refused.outcome.committed).toBe(false);
        expect(subjects()).toEqual(['create item one', 'create item two']);
        expect(git('status', '--porcelain')).toBe('');
    });

    it('waits while the lock is held, and nothing is lost meanwhile', async () => {
        const release = await lock();

        await saved('one', { 'one.yaml': 'a\n', 'list.yaml': '1\n' });
        await saved('two', { 'two.yaml': 'b\n', 'list.yaml': '2\n' });
        await release();

        await saved('three', { 'three.yaml': 'c\n' });

        expect(subjects()).toEqual(['create item one', 'create item two', 'create item three']);
        expect(git('status', '--porcelain')).toBe('');
    });

    it('takes a removal too', async () => {
        await saved('one', { 'one.yaml': 'a\n' });
        const release = await lock();

        await saved('gone', { 'one.yaml': null });
        await release();

        await saved('two', { 'two.yaml': 'b\n' });

        expect(subjects()).toEqual(['create item one', 'create item gone', 'create item two']);
        expect(git('status', '--porcelain')).toBe('');
    });

    it('leaves alone a file a person changed since', async () => {
        const release = await lock();

        await saved('one', { 'one.yaml': 'a\n', 'kept.yaml': 'k\n' });
        await release();
        await write(`${FOLDER}/one.yaml`, 'edited by hand\n');

        await savedFile('two');

        expect(subjects()).toEqual(['create item one', 'create item two']);
        expect(git('status', '--porcelain')).toBe(`?? ${FOLDER}/one.yaml`);
    });

    it('owes no more than its commit would have taken: what is under its paths', async () => {
        await write(`${FOLDER}/mine.yaml`, 'mine\n');
        const release = await lock();

        await savedFile('one');
        await release();

        await savedFile('two');

        expect(subjects()).toEqual(['create item one', 'create item two']);
        expect(git('status', '--porcelain')).toBe(`?? ${FOLDER}/mine.yaml`);
    });

    it('never takes a value typed into a secret', async () => {
        const secret =
            'id: dev\nname: Dev\nvariables:\n  - name: TOKEN\n    value: hunter-two\n    enabled: true\n    secret: true\n';
        const release = await lock();

        await saved('one', { 'environments/dev.yaml': secret, 'one.yaml': 'a\n' });
        await release();

        await saved('two', { 'two.yaml': 'b\n' });

        // A value no commit hash can spell.
        expect(git('log', '-p')).not.toContain('hunter-two');
        expect(git('status', '--porcelain')).toBe(`?? ${FOLDER}/environments/`);
        expect(subjects()).toEqual(['create item one', 'create item two']);
    });

    it('keeps the write going when what it owes cannot be read', async () => {
        await write('.mandor/owed-commits.json', '{ nope');

        const written = await saved('one', { 'one.yaml': 'a\n' });

        expect(written.outcome).toEqual({ committed: true });
    });
});
