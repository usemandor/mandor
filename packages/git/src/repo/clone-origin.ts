import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { renameWithRetry, writeRepoTree } from '@mandor/store-fs';

import type { NetworkAccess } from '../git/network-access.js';
import { cloneRepo } from './clone-repo.js';
import { commitMessage } from './commit-message.js';
import { hasCommits } from './has-commits.js';
import { initRepo as initGitRepo } from './init-repo.js';
import { nameFirstBranch } from './name-first-branch.js';
import { OriginForeignError } from './origin-foreign-error.js';
import { pushBranch } from './push-branch.js';
import { isPrivateEntry } from './private-dir.js';
import { untrackPrivate } from './keep-private.js';

/** Mandor names the first branch of a repo it starts: what git defaults to varies by machine. */
const FIRST_BRANCH = 'main';

/** The copy of an origin to bring down: the folder it goes to, and the name of a new repo. */
export type OriginCopy = { name: string; root: string };

/**
 * Brings the work of a remote origin to this machine. The copy is built beside its final place
 * and moved in only when whole, so a failure never leaves a half copy that would be taken for
 * the real one. An origin with nothing in it is started as an empty repo and published; one
 * that holds anything but a Mandor repo is refused, because mixing in somebody else's files
 * would put them under Mandor's commits.
 */
export async function cloneOrigin(origin: OriginCopy, access: NetworkAccess): Promise<void> {
    const partial = `${origin.root}.partial`;

    await rm(partial, { force: true, recursive: true });
    await mkdir(dirname(partial), { recursive: true });

    try {
        await cloneRepo(access, partial);
        await settle(origin, access, partial);
        await renameWithRetry(partial, origin.root);
    } catch (error) {
        await rm(partial, { force: true, recursive: true });

        throw error;
    }
}

async function settle(origin: OriginCopy, access: NetworkAccess, dir: string): Promise<void> {
    if (await hasCommits(dir)) {
        await assertMandorRepo(access.url, dir);
        await dropForeignPrivate(dir);

        return;
    }

    await nameFirstBranch(dir, FIRST_BRANCH);
    await writeRepoTree(dir, origin.name);
    await initGitRepo(dir);
    await pushBranch(dir, access);
}

async function assertMandorRepo(url: string, dir: string): Promise<void> {
    const found = await stat(join(dir, 'mandor.yaml')).then(
        () => true,
        () => false,
    );

    if (!found) {
        throw new OriginForeignError(url);
    }
}

/**
 * The private directory is the session of one machine: its conflicts, secrets and caches. One
 * the origin carries was put there by another hand, past the ignore rule, and this copy takes
 * none of it: a planted conflict would write where it names once resolved, `.git/config`
 * included. It leaves the branch in a commit the next sync sends, as a sync does with one a move
 * brings, and the disk, before the copy is moved into its place. Every entry of the root that is
 * that directory in any case goes: where names ignore case they are all the same one.
 */
async function dropForeignPrivate(dir: string): Promise<void> {
    await untrackPrivate(dir, commitMessage({ kind: 'untrack-private' }));

    for (const name of (await readdir(dir)).filter(isPrivateEntry)) {
        await rm(join(dir, name), { force: true, recursive: true });
    }
}
