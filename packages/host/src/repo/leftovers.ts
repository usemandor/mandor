import { status, type RepoChange } from '@mandor/git';
import { heldByBatches, inRepoTurn, isWriteTemporary } from '@mandor/store-fs';
import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { commitHeld, forgetCommits, type CommitRequest } from './commit-scheduler.js';
import { importedGroups } from './imported-leftovers.js';
import { outsideCommit } from './outside-changes.js';
import { committable, type SecretsHome, takeOutSecretValues } from './outside-secrets.js';
import { inTurnBehind, stagedApart } from './staged-apart.js';

/** Paths that go to the history together, how it names them and where their secrets would go. */
export type OwedCommit = { paths: readonly string[]; change: RepoChange; home: SecretsHome };

/** One commit the history is owed. */
type Owed = CommitRequest & { home: SecretsHome };

/**
 * The files that list many documents at once: a change that rewrites one is not thereby about
 * every document whose commit carries it too.
 */
const LISTINGS = new Set(['collections.yaml', 'mandor.yaml', 'globals.yaml']);

/**
 * By root, and kept when its origin closes: a change of structure asked of it later commits what
 * is under it before taking it away.
 */
const owedByRoot = new Map<string, Set<Owed>>();

function owedTo(root: string): Set<Owed> {
    const owed = owedByRoot.get(root) ?? new Set<Owed>();

    owedByRoot.set(root, owed);

    return owed;
}

/** Adds a commit of its own, made by whoever next settles what the repo owes. */
export function oweCommit(root: string, { paths, change, home }: OwedCommit): void {
    owedTo(root).add({ root, key: `owed:${paths.join('\n')}`, paths: [...paths], change, home });
}

/** Forgets every commit a repo waits for: it is being taken off this machine. */
export function forgetHistory(root: string): void {
    owedByRoot.delete(root);
    forgetCommits(root);
}

function isUnder(path: string, place: string): boolean {
    return path === place || path.startsWith(`${place}/`);
}

function isNear(path: string, places: readonly string[]): boolean {
    return places.some((place) => isUnder(path, place) || isUnder(place, path));
}

/** Whether a change at `places` is about what this commit holds. */
function touches({ paths, fit }: Owed, places: readonly string[]): boolean {
    // Files that stand by themselves are each about themselves, a list of documents too.
    const own = fit === undefined ? paths.filter((path) => !LISTINGS.has(basename(path))) : [];

    return (own.length === 0 ? paths : own).some((path) => isNear(path, places));
}

/**
 * Takes stock of what the tree holds and no commit does: an edit whose commit a crash or a closed
 * app cut short, a file changed while the app was not watching. The temporary of a write that
 * never landed is removed: it was never anyone's file. A value typed into a secret leaves its
 * file here, before anything can commit it. What a half imported collection left goes together,
 * and everything else in one commit of its own.
 * The commits are left owed: reading the repo does not need them.
 */
export function sweepLeftovers(root: string, home: SecretsHome): Promise<void> {
    return inRepoTurn(root, async () => {
        const { staged, unstaged, untracked } = await status(root);
        const owedAlready = [...owedTo(root)].flatMap((owed) => owed.paths);
        const paths: string[] = [];

        for (const path of new Set([...staged, ...unstaged, ...untracked])) {
            const known = owedAlready.some((owed) => isUnder(path, owed));

            if (!known && (await takeStockOf(root, path, home))) {
                paths.push(path);
            }
        }

        // What a batch still writes is no half imported collection: it waits with the rest.
        const held = new Set(await heldByBatches(root, paths));
        const free = paths.filter((path) => !held.has(path));
        const { groups, rest } = await importedGroups(root, free);
        const together = [...rest, ...held];

        for (const group of groups) {
            oweCommit(root, { ...group, home });
        }

        if (together.length > 0) {
            owedTo(root).add({ ...outsideCommit(root, together, home), home });
        }
    });
}

/** Whether the history is owed this path, once a temporary is gone and a secret is out of it. */
async function takeStockOf(root: string, path: string, home: SecretsHome): Promise<boolean> {
    if (isWriteTemporary(path)) {
        await rm(join(root, path), { force: true });

        return false;
    }

    return takeOutSecretValues(root, path, home);
}

/**
 * Commits what is owed, each commit in its own turn of the repo, behind whoever asks for one: a
 * save made meanwhile waits for one part of it and not for all. What is owed while it runs is
 * taken too. Stopped, what remains stays on disk, where the next opening finds it. Left there for
 * good, it would keep the tree dirty, and a dirty tree takes nothing from the remote.
 */
export async function commitLeftovers(root: string, stopped: () => boolean): Promise<void> {
    for (const owed of owedTo(root)) {
        const staged =
            !stopped() &&
            (await stagedApart(root, {
                paths: () => committable(root, owed.paths, owed.home),
                // Nothing once a change that needed the commit has made it.
                still: async (part) =>
                    owedTo(root).has(owed) ? committable(root, part, owed.home) : [],
                stopped,
            }));

        if (!staged) {
            return;
        }

        await inTurnBehind(root, () => settle(root, owed));
    }
}

/**
 * Commits what is owed about `places` in a turn the caller holds: what the tree held there lands
 * under its own message before the change of the caller does.
 */
export async function commitOwed(root: string, places: readonly string[]): Promise<void> {
    for (const owed of [...owedTo(root)].filter((each) => touches(each, places))) {
        await settle(root, aboutPlaces(root, owed, places));
    }
}

/**
 * Of files owed together that stand by themselves, a change takes the ones it is about and leaves
 * the rest owed. A group goes whole.
 */
function aboutPlaces(root: string, owed: Owed, places: readonly string[]): Owed {
    const near = owed.paths.filter((path) => isNear(path, places));

    if (owed.fit === undefined || near.length === owed.paths.length) {
        return owed;
    }

    const apart = { ...owed, paths: near };

    owed.paths = owed.paths.filter((path) => !isNear(path, places));
    owedTo(root).add(apart);

    return apart;
}

async function settle(root: string, owed: Owed): Promise<void> {
    if (!owedTo(root).delete(owed)) {
        return;
    }

    // Looked at again in the turn of the commit: a value may have been typed in meanwhile.
    const paths = await committable(root, owed.paths, owed.home);

    if (paths.length > 0) {
        await commitHeld({ ...owed, paths });
    }
}
