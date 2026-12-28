import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { commitPaths, initRepo } from '@mandor/git';
import { writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { KnownRepo } from '../../../src/repos/known-repos.js';
import { savedWrite } from '../../../src/repos/saved-write.js';

const REQUESTS = 'workspaces/payments/collections/billing';

let home: string;
let root: string;
let trace: string;
let origin: KnownRepo;

beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), 'mandor-git-count-'));
    root = join(home, 'repo');
    trace = join(home, 'trace.log');
    origin = { origin: 'Local', id: 'local', root, commits: true };

    await mkdir(root);
    await writeRepoTree(root, 'Demo');
    await initRepo(root);
});

afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(home, { recursive: true, force: true, maxRetries: 5 });
});

async function write(path: string, text: string): Promise<void> {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
}

/** From here on, every git process says in `trace` which command it is. */
async function countFromHere(): Promise<void> {
    const config = join(home, 'gitconfig');
    const spelled = trace.replaceAll('\\', '/');

    await writeFile(
        config,
        `[user]\n  name = Demo\n  email = demo@example.test\n[maintenance]\n  auto = false\n[gc]\n  auto = 0\n[trace2]\n  normalTarget = ${spelled}\n  normalBrief = true\n`,
    );
    vi.stubEnv('GIT_CONFIG_GLOBAL', config);
    execFileSync('git', ['--version']);
    await rm(trace, { force: true });
}

/** The git commands run since the last call, in order. */
async function counted(): Promise<string[]> {
    const lines = (await readFile(trace, 'utf8')).split('\n');

    await rm(trace);

    return lines.flatMap((line) => /^cmd_name (\S+)/.exec(line)?.[1] ?? []);
}

describe('the git processes of a write that is saved', () => {
    it('are, for a request, those of its commit and no other', async () => {
        await countFromHere();
        await write(`${REQUESTS}/one.yaml`, 'a: 1\n');
        await commitPaths(root, [`${REQUESTS}/one.yaml`], 'one');
        const commit = await counted();

        await savedWrite(origin, {
            paths: [`${REQUESTS}/two.yaml`],
            change: () => ({ kind: 'create-item', name: 'two' }),
            work: () => write(`${REQUESTS}/two.yaml`, 'a: 2\n'),
        });

        expect(commit).toContain('commit');
        expect(await counted()).toEqual(commit);
    });
});
