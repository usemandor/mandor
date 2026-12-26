import { commitMessage, commitPaths, type RepoChange } from '@mandor/git';
import { inTurn } from '@mandor/store-fs';

import { trackWrite } from '../runtime/write-drain.js';
import { announceCommitFailed, announceCommitted } from './commit-events.js';
import { changeOf, landingWith } from './landing-together.js';

/**
 * How long an entity has to stay quiet before its edits become a commit. The renderer writes an
 * item after 400 ms of calm in the keyboard, so this one is longer on purpose: a pause in the
 * work is one commit, and the pauses between keystrokes are none.
 */
const COMMIT_QUIET_MS = 1500;

/**
 * How long a refused commit waits before each new try of its own. A git of another process (the
 * command line, an editor) holds the index for a moment; one that keeps refusing waits for the
 * next flush instead of retrying for ever.
 */
const RETRY_MS = [2000, 10_000, 30_000];

/** Everything one key has gathered while it waited: its paths, and how it will be named. */
type Pending = {
    key: string;
    change: RepoChange;
    paths: Set<string>;
    /** Empty for a key that failed past its tries and waits for the next flush. */
    timer: ReturnType<typeof setTimeout> | null;
    /** How many times git refused it in a row. */
    tries: number;
};

const waiting = new Map<string, Map<string, Pending>>();
/** Their calm is over and they wait for the turn of the repo. */
const due = new Map<string, Map<string, Pending>>();
const inFlight = new Map<string, Set<Promise<void>>>();

/** What a write asks the scheduler for: the key it waits under and the paths it will commit. */
export type CommitRequest = {
    root: string;
    key: string;
    paths: string[];
    change: RepoChange;
};

/**
 * Asks for a commit of `paths` once `key` has been quiet for `quietMs`. Every call of the key
 * starts the calm again, adds its paths to the ones already waiting and replaces the change that
 * will name the commit: the last write is the one the history should read.
 */
export function scheduleCommit(request: CommitRequest, quietMs = COMMIT_QUIET_MS): void {
    const { root, key, paths, change } = request;
    const keys = keysOf(waiting, root);
    const earlier = keys.get(key);

    if (earlier?.timer) {
        clearTimeout(earlier.timer);
    }

    keys.set(key, {
        key,
        change,
        paths: new Set([...(earlier?.paths ?? []), ...paths]),
        timer: setTimeout(() => {
            void commitKey(root, key);
        }, quietMs),
        tries: 0,
    });
}

/**
 * Commits all of them in one now, in a turn of the repo the caller holds. What git refuses waits
 * under its key and is tried again, like any other commit.
 */
export function commitHeld(root: string, requests: readonly CommitRequest[]): Promise<void> {
    return land(
        root,
        requests.map(({ key, paths, change }) => ({
            key,
            change,
            paths: new Set(paths),
            timer: null,
            tries: 0,
        })),
    );
}

/** Whether `key` is waiting for its calm: an edit of the app that has not landed yet. */
export function hasPendingCommit(root: string, key: string): boolean {
    return waiting.get(root)?.has(key) === true;
}

/** Commits every key of the repo now, and answers once they and anything in the air landed. */
export async function flushCommits(root: string): Promise<void> {
    for (const key of [...(waiting.get(root)?.keys() ?? [])]) {
        void commitKey(root, key);
    }

    await Promise.all([...(inFlight.get(root) ?? [])]);
}

/** Flushes every repo, for the moment the app is about to leave. */
export async function flushAllCommits(): Promise<void> {
    await Promise.all([...waiting.keys(), ...inFlight.keys()].map((root) => flushCommits(root)));
}

/** Forgets what `key` was waiting to commit: the file it named is about to be taken back. */
export function cancelCommit(root: string, key: string): void {
    const earlier = waiting.get(root)?.get(key);

    if (earlier?.timer) {
        clearTimeout(earlier.timer);
    }

    waiting.get(root)?.delete(key);
    due.get(root)?.delete(key);
}

/** Forgets what every key of a repo was waiting to commit: the repo itself is going. */
export function forgetCommits(root: string): void {
    for (const key of [...keysOf(waiting, root).keys(), ...keysOf(due, root).keys()]) {
        cancelCommit(root, key);
    }
}

function keysOf(where: Map<string, Map<string, Pending>>, root: string): Map<string, Pending> {
    const existing = where.get(root);

    if (existing !== undefined) {
        return existing;
    }

    const fresh = new Map<string, Pending>();

    where.set(root, fresh);

    return fresh;
}

/** Takes the key out of the wait and hands its commit to the turn, held until it settles. */
function commitKey(root: string, key: string): Promise<void> {
    const entry = waiting.get(root)?.get(key);

    if (entry === undefined) {
        return Promise.resolve();
    }

    if (entry.timer) {
        clearTimeout(entry.timer);
    }

    waiting.get(root)?.delete(key);

    return track(root, commit(root, entry));
}

function commit(root: string, entry: Pending): Promise<void> {
    const line = keysOf(due, root);
    const earlier = line.get(entry.key);

    line.set(entry.key, {
        ...entry,
        paths: new Set([...(earlier?.paths ?? []), ...entry.paths]),
    });

    return inTurn(root, () => landDue(root, entry.key));
}

/** Nothing once an earlier turn took it along. */
async function landDue(root: string, key: string): Promise<void> {
    const line = keysOf(due, root);
    const entry = line.get(key);

    if (entry === undefined) {
        return;
    }

    const landing = landingWith(entry, line.values());

    for (const each of landing) {
        line.delete(each.key);
    }

    await land(root, landing);
}

/** Makes one commit of all of them, in the turn of the repo. */
async function land(root: string, landing: readonly Pending[]): Promise<void> {
    const paths = landing.flatMap((entry) => [...entry.paths]);

    try {
        if (await commitPaths(root, paths, commitMessage(changeOf(landing)))) {
            announceCommitted(root);
        }
    } catch (error) {
        for (const entry of landing) {
            giveBack(root, entry);
        }

        announceCommitFailed(root, error);
    }
}

/**
 * What git refused goes back to its key, joined with whatever the key gathered meanwhile, and is
 * tried again after a while: the origin that keeps a single copy has no synchronization to flush
 * it, and an edit would wait out of every commit until the next one of its key.
 */
function giveBack(root: string, entry: Pending): void {
    const { key } = entry;
    const keys = keysOf(waiting, root);
    const newer = keys.get(key);
    const tries = entry.tries + 1;

    keys.set(key, {
        key,
        change: newer?.change ?? entry.change,
        paths: new Set([...entry.paths, ...(newer?.paths ?? [])]),
        timer: newer?.timer ?? retryTimer(root, key, tries),
        tries,
    });
}

function retryTimer(
    root: string,
    key: string,
    tries: number,
): ReturnType<typeof setTimeout> | null {
    const wait = RETRY_MS[tries - 1];

    if (wait === undefined) {
        return null;
    }

    return setTimeout(() => {
        void commitKey(root, key);
    }, wait);
}

/** Held by the drain of writes, so leaving the app waits for the commit and not only the file. */
function track(root: string, job: Promise<void>): Promise<void> {
    const jobs = inFlight.get(root) ?? new Set<Promise<void>>();
    const done = trackWrite(job).finally(() => {
        jobs.delete(done);
    });

    inFlight.set(root, jobs);
    jobs.add(done);

    return done;
}
