import { stageFiles, status, unstagedParts, type RepoChange } from '@mandor/git';
import { inTurn, isWriteTemporary } from '@mandor/store-fs';
import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { trackWrite } from '../runtime/write-drain.js';
import {
    commitHeld,
    forgetCommits,
    hasPendingCommit,
    type CommitRequest,
} from './commit-scheduler.js';
import { importedGroups } from './imported-leftovers.js';
import { landingWith } from './landing-together.js';
import { outsideCommit } from './outside-changes.js';
import { type SecretsHome, takeOutSecretValues } from './outside-secrets.js';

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

/** Whether a change at `places` is about what this commit holds. */
function touches({ paths }: Owed, places: readonly string[]): boolean {
    const own = paths.filter((path) => !LISTINGS.has(basename(path)));

    return (own.length === 0 ? paths : own).some((path) =>
        places.some((place) => isUnder(path, place) || isUnder(place, path)),
    );
}

/**
 * Takes stock of what the tree holds and no commit does: an edit whose commit a crash or a closed
 * app cut short, a file changed while the app was not watching. The temporary of a write that
 * never landed is removed: it was never anyone's file. A value typed into a secret leaves its
 * file here, before anything can commit it. What a half imported collection left goes together.
 * The commits are left owed: reading the repo does not need them.
 */
export function sweepLeftovers(root: string, home: SecretsHome): Promise<void> {
    return inTurn(root, async () => {
        const { staged, unstaged, untracked } = await status(root);
        const owedAlready = [...owedTo(root)].flatMap((owed) => owed.paths);
        const paths: string[] = [];

        for (const path of new Set([...staged, ...unstaged, ...untracked])) {
            const known = owedAlready.some((owed) => isUnder(path, owed));

            if (!known && (await takeStockOf(root, path, home))) {
                paths.push(path);
            }
        }

        const { groups, rest } = await importedGroups(root, paths);

        for (const group of groups) {
            oweCommit(root, { ...group, home });
        }

        for (const path of rest) {
            owedTo(root).add({ ...outsideCommit(root, path), home });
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
 * Commits what is owed, each in its own commit and its own turn of the repo, behind whoever asks
 * for one: a save made meanwhile waits for one commit and not for all of them. Only what many
 * edits made outside left goes together. What is owed while
 * it runs is taken too. Stopped, what remains stays on disk, where the next opening finds it. Left
 * there for good, it would keep the tree dirty, and a dirty tree takes nothing from the remote.
 */
export async function commitLeftovers(root: string, stopped: () => boolean): Promise<void> {
    for (const owed of owedTo(root)) {
        if (stopped() || !(await stagedApart(root, owed, stopped))) {
            return;
        }

        await inTurnBehind(root, () => settle(root, landingWith(owed, owedTo(root))));
    }
}

function inTurnBehind<T>(root: string, work: () => Promise<T>): Promise<T> {
    return trackWrite(inTurn(root, work, { behind: true }));
}

/**
 * Hands git the files of a large commit in parts, each in a turn of its own: writing them down is
 * most of what the commit takes, and a save made meanwhile waits for one part. A commit names its
 * own paths, so what waits here goes under no other message. Answers false when stopped halfway.
 */
async function stagedApart(root: string, owed: Owed, stopped: () => boolean): Promise<boolean> {
    const parts = await inTurnBehind(root, () => partsOf(root, owed));

    // What fits in one part is staged by the commit itself, in the same turn.
    if (parts.length < 2) {
        return true;
    }

    for (const part of parts) {
        if (stopped()) {
            return false;
        }

        await inTurnBehind(root, () => stagePart(root, owed, part));
    }

    return true;
}

/** None when git does not answer: the commit asks it again, and says what it refuses. */
async function partsOf(root: string, owed: Owed): Promise<string[][]> {
    return unstagedParts(root, await committable(root, owed)).catch(() => []);
}

/**
 * Nothing once a change that needed the commit has made it. A part git refuses, for a file gone
 * meanwhile, is left whole to the commit.
 */
async function stagePart(root: string, owed: Owed, part: readonly string[]): Promise<void> {
    if (owedTo(root).has(owed)) {
        await stageFiles(root, part).catch(() => undefined);
    }
}

/**
 * Commits what is owed about `places`, whole, in a turn the caller holds: what the tree held
 * there lands under its own message before the change of the caller does.
 */
export async function commitOwed(root: string, places: readonly string[]): Promise<void> {
    const touched = new Set([...owedTo(root)].filter((each) => touches(each, places)));

    for (const owed of touched) {
        const landing = landingWith(owed, touched);

        await settle(root, landing);

        for (const each of landing) {
            touched.delete(each);
        }
    }
}

/** One commit of all of them, less what another turn settled first. */
async function settle(root: string, landing: readonly Owed[]): Promise<void> {
    const left: Owed[] = [];

    for (const owed of landing.filter((each) => owedTo(root).delete(each))) {
        const paths = await committable(root, owed);

        if (paths.length > 0) {
            left.push({ ...owed, paths });
        }
    }

    if (left.length > 0) {
        await commitHeld(root, left);
    }
}

/** Looked at again in the turn of the commit: a value may have been typed in meanwhile. */
async function committable(root: string, { paths, home }: Owed): Promise<string[]> {
    const kept: string[] = [];

    for (const path of paths) {
        // An edit of the app waiting for its calm commits the path already, under its own name.
        if (!hasPendingCommit(root, path) && (await takeOutSecretValues(root, path, home))) {
            kept.push(path);
        }
    }

    return kept;
}
