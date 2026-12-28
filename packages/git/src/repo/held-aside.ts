import { rm } from 'node:fs/promises';
import { join } from 'node:path';

import { run } from '../git/run.js';
import { holdingSecrets } from './held-back.js';
import { type Aside, readAside, restoreAside } from './keep-private.js';
import { literally } from './literally.js';
import { pathParts } from './path-parts.js';
import { pathsOf } from './paths-of.js';
import { status } from './status.js';
import { trackedUnder } from './tracked-under.js';

/** Every file with something pending, staged or not, once. */
async function pendingIn(root: string): Promise<string[]> {
    const { staged, unstaged, untracked } = await status(root);

    return [...new Set([...staged, ...unstaged, ...untracked])];
}

/** The ones of `files` the origin changed too since the two parted: a move would write them. */
async function movedByOrigin(root: string, files: readonly string[]): Promise<string[]> {
    const args = ['diff', '--name-only', '--no-renames', '-z', 'HEAD...@{u}'];
    const incoming = new Set(pathsOf(await run(args, root)));

    return files.filter((file) => incoming.has(file));
}

/** Gives each of these back what the last commit has there, or takes away a file of nobody. */
async function clearOfMove(root: string, files: readonly string[]): Promise<void> {
    const tracked = new Set(await trackedUnder(root, files));

    for (const part of pathParts([...tracked].map(literally))) {
        await run(['checkout', '-q', 'HEAD', '--', ...part], root);
    }

    for (const file of files.filter((each) => !tracked.has(each))) {
        await rm(join(root, file), { force: true });
    }
}

/**
 * Readies a tree for a move of the branch when all it has pending are files that hold the value
 * of a secret, which no commit will ever take: they must not stop the synchronization. Those the
 * origin changed too are read and taken out of the way, for `restoreAside` to put back as they
 * were; the rest stay where they are. Answers `null` when something else is waiting for a commit.
 */
export async function setHeldAside(root: string): Promise<Aside | null> {
    const pending = await pendingIn(root);

    if ((await holdingSecrets(root, pending)).length < pending.length) {
        return null;
    }

    if (pending.length === 0) {
        return new Map();
    }

    // Another program can have added one: a move refuses an index that holds anything.
    await run(['reset', '-q'], root);

    const aside = await readAside(root, await movedByOrigin(root, pending));

    try {
        await clearOfMove(root, [...aside.keys()]);
    } catch (error) {
        await restoreAside(root, aside);

        throw error;
    }

    return aside;
}
