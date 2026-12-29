import { everyTurnOver, turnOver, inRepoTurn } from '@mandor/store-fs';

import { trackWrite } from '../runtime/write-drain.js';
import { announceCommitFailed } from './commit-events.js';
import { commitNamed, commitTaken, type CommitName } from './commit-named.js';
import { stagedApart } from './staged-apart.js';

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

/**
 * Which of the paths of a commit may still go, asked as it is made. Set for a commit of files that
 * stand by themselves, which can also be handed to git ahead in parts.
 */
type Fit = (paths: readonly string[]) => Promise<readonly string[]>;

/** Which of the paths of a commit are not to go yet: whoever writes them has not ended. */
type Later = (paths: readonly string[]) => Promise<readonly string[]>;

/** Everything one key has gathered while it waited: its paths, and how it will be named. */
type Pending = {
    change: CommitName;
    fit?: Fit | undefined;
    later?: Later | undefined;
    paths: Set<string>;
    /** Empty for a key that failed past its tries and waits for the next flush. */
    timer: ReturnType<typeof setTimeout> | null;
    /** How many times git refused it in a row. */
    tries: number;
};

type Due = { root: string; key: string; entry: Pending };

const waiting = new Map<string, Map<string, Pending>>();
/** Their calm is over and they wait for the turn of the repo. */
const due = new Set<Due>();
const inFlight = new Map<string, Set<Promise<void>>>();

/** What a write asks the scheduler for: the key it waits under and the paths it will commit. */
export type CommitRequest = {
    root: string;
    key: string;
    paths: string[];
    change: CommitName;
    fit?: Fit | undefined;
    later?: Later | undefined;
};

/**
 * Asks for a commit of `paths` once `key` has been quiet for `quietMs`. Every call of the key
 * starts the calm again, adds its paths to the ones already waiting and replaces the change that
 * will name the commit: the last write is the one the history should read.
 */
export function scheduleCommit(request: CommitRequest, quietMs = COMMIT_QUIET_MS): void {
    const { root, key, paths, change, fit, later } = request;
    const keys = keysOf(root);
    const earlier = keys.get(key);

    if (earlier?.timer) {
        clearTimeout(earlier.timer);
    }

    keys.set(key, {
        change,
        fit,
        later,
        paths: new Set([...(earlier?.paths ?? []), ...paths]),
        timer: setTimeout(() => {
            void commitKey(root, key);
        }, quietMs),
        tries: 0,
    });
}

/**
 * Commits now, in a turn of the repo the caller holds. What git refuses waits under its key and
 * is tried again, like any other commit.
 */
export function commitHeld({ root, key, paths, ...named }: CommitRequest): Promise<void> {
    return land(root, key, { ...named, paths: new Set(paths), timer: null, tries: 0 });
}

/** Whether `key` is waiting for its calm: an edit of the app that has not landed yet. */
export function hasPendingCommit(root: string, key: string): boolean {
    return waiting.get(root)?.has(key) === true;
}

/**
 * Commits every key of the repo now, and answers once they, anything in the air and the turns
 * asked so far landed: a change of structure is answered before its commit, which holds one.
 */
export async function flushCommits(root: string): Promise<void> {
    for (const key of [...(waiting.get(root)?.keys() ?? [])]) {
        void commitKey(root, key);
    }

    await Promise.all([...(inFlight.get(root) ?? []), turnOver(root)]);
}

/** Flushes every repo, for the moment the app is about to leave. */
export async function flushAllCommits(): Promise<void> {
    await Promise.all([...waiting.keys(), ...inFlight.keys()].map((root) => flushCommits(root)));
    // A repo with nothing but a change of structure behind its answer is in neither list.
    await everyTurnOver();
}

/** Forgets what `key` was waiting to commit: the file it named is about to be taken back. */
export function cancelCommit(root: string, key: string): void {
    const earlier = waiting.get(root)?.get(key);

    if (earlier?.timer) {
        clearTimeout(earlier.timer);
    }

    waiting.get(root)?.delete(key);
    forgetDue((each) => each.root === root && each.key === key);
}

function forgetDue(isForgotten: (each: Due) => boolean): void {
    for (const each of [...due].filter(isForgotten)) {
        due.delete(each);
    }
}

/** Forgets what every key of a repo was waiting to commit: the repo itself is going. */
export function forgetCommits(root: string): void {
    for (const key of [...(waiting.get(root)?.keys() ?? [])]) {
        cancelCommit(root, key);
    }

    forgetDue((each) => each.root === root);
}

function keysOf(root: string): Map<string, Pending> {
    const existing = waiting.get(root);

    if (existing !== undefined) {
        return existing;
    }

    const fresh = new Map<string, Pending>();

    waiting.set(root, fresh);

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

    return track(root, commit(root, key, entry));
}

async function commit(root: string, key: string, entry: Pending): Promise<void> {
    const { fit, paths } = entry;
    const own = { root, key, entry };

    due.add(own);

    // Asked before anything is staged: what has to wait is not written down again and again.
    // With nothing to ask, the commit takes its turn at once, ahead of what comes after it.
    const waits = entry.later !== undefined && (await entry.later([...paths])).length > 0;

    // A commit of many files has git write them down in parts, so a save waits for one of them.
    if (fit !== undefined && paths.size > 1 && !waits) {
        await stagedApart(root, {
            paths: () => (due.has(own) ? fit([...paths]) : Promise.resolve([])),
            still: (part) => (due.has(own) ? fit(part) : Promise.resolve([])),
            stopped: () => !due.has(own),
        });
    }

    await inRepoTurn(root, async () => {
        // Forgotten while it waited: whoever forgot it is taking its files away.
        if (due.delete(own)) {
            await land(root, key, entry);
        }
    });
}

/** Makes the commit of one entry, in the turn of the repo. */
async function land(root: string, key: string, entry: Pending): Promise<void> {
    let paths = await readyOf(root, key, entry);

    if (paths.length === 0) {
        return;
    }

    try {
        // What may go can have changed since it was asked for.
        paths = (await entry.fit?.(paths)) ?? paths;
        await commitNamed(root, paths, entry.change);
    } catch (error) {
        const left = await commitTaken(root, paths, entry.change);

        giveBack(root, key, { ...entry, paths: new Set(left) });
        announceCommitFailed(root, error);
    }
}

/** What of an entry may land now; the rest waits under its key and is asked again after a calm. */
async function readyOf(root: string, key: string, entry: Pending): Promise<readonly string[]> {
    const paths = [...entry.paths];
    const held = new Set(await entry.later?.(paths));

    if (held.size > 0) {
        keep(root, key, { ...entry, paths: held }, COMMIT_QUIET_MS);
    }

    return paths.filter((path) => !held.has(path));
}

/**
 * What git refused goes back to its key and is tried again after a while: the origin that keeps a
 * single copy has no synchronization to flush it, and an edit would wait out of every commit until
 * the next one of its key.
 */
function giveBack(root: string, key: string, entry: Pending): void {
    const tries = entry.tries + 1;

    keep(root, key, { ...entry, tries }, RETRY_MS[tries - 1]);
}

/**
 * Puts an entry back under its key, joined with whatever the key gathered meanwhile, to be tried
 * after `wait`; with none, at the next flush.
 */
function keep(root: string, key: string, entry: Pending, wait: number | undefined): void {
    const newer = keysOf(root).get(key);

    // What the key gathered meanwhile names the commit: the last write is the one history reads.
    keysOf(root).set(key, {
        ...entry,
        ...(newer && { change: newer.change, fit: newer.fit, later: newer.later }),
        paths: new Set([...entry.paths, ...(newer?.paths ?? [])]),
        timer: newer?.timer ?? timerOf(root, key, wait),
    });
}

function timerOf(
    root: string,
    key: string,
    wait: number | undefined,
): ReturnType<typeof setTimeout> | null {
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
