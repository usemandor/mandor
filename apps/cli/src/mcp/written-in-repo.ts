import { resolve } from 'node:path';

import type { RepoChange } from '@mandor/git';
import { inRepoTurn } from '@mandor/store-fs';

import type { KnownRepo } from '../repos/known-repos.js';
import { savedWrite } from '../repos/saved-write.js';

/** A write of a tool: the work, where it lands in the repo and how its commit reads. */
export type RepoWrite<T> = {
    repo: KnownRepo;
    /** Spelled from the root of the repo, as git spells them; only these go in the commit. */
    paths: readonly string[];
    change: (result: T) => RepoChange;
    work: () => Promise<T>;
};

/** A write of a tool of the server: one still waiting for its turn when the server stops never starts. */
export type ServedWrite<T> = RepoWrite<T> & { ended: AbortSignal };

/**
 * Whether the write went to the history of its origin, why not when git refused, and whether the
 * end of its batch saves it.
 */
export type Committed = { committed: boolean; commitError?: string; commitPending?: true };

/**
 * Runs the write in the turn of its repo and saves it in one commit before the turn is over: two
 * calls an agent makes at once would otherwise meet on the lock of git. A refused commit leaves
 * the files written and is told beside the result; a failed write commits nothing.
 */
export function writtenInRepo<T extends object>(write: ServedWrite<T>): Promise<T & Committed> {
    return inRepoTurns(write.ended, [write.repo.root], () => committedWrite(write));
}

/** Runs `work` once it holds the turn of every repo, taken one after the other in this order. */
function inTurns<T>(roots: readonly string[], work: () => Promise<T>): Promise<T> {
    const [first, ...rest] = roots;

    if (first === undefined) {
        return work();
    }

    return inRepoTurn(first, () => inTurns(rest, work));
}

function withoutCase(path: string): string {
    return path.toLowerCase();
}

/** Where the disk ignores the case of a name, two spellings of a folder are one. */
const SPELLED: Partial<Record<NodeJS.Platform, (path: string) => string>> = {
    darwin: withoutCase,
    win32: withoutCase,
};

/** The same folder however it is spelled. */
function folderOf(root: string): string {
    const path = resolve(root);

    return SPELLED[process.platform]?.(path) ?? path;
}

/**
 * Each repo once, in an order every process agrees on: a repo asked for twice would wait on
 * itself.
 */
function oneOrder(roots: readonly string[]): string[] {
    return [...new Map(roots.map((root) => [folderOf(root), root]))]
        .toSorted(([left], [right]) => (left < right ? -1 : 1))
        .map(([, root]) => root);
}

/**
 * Runs `work` in the turn of every repo it writes in, taken in one order so two calls that share
 * two repos never hold one each while they wait for the other. Once the server stopped serving,
 * work still waiting never starts: the server leaves when the turns already taken are over.
 */
export function inRepoTurns<T>(
    ended: AbortSignal,
    roots: readonly string[],
    work: () => Promise<T>,
): Promise<T> {
    return inTurns(oneOrder(roots), async () => {
        ended.throwIfAborted();

        return work();
    });
}

/**
 * The write and its commit, for a caller that holds the turn of the repo already: a call that
 * checks several things before it writes any takes the turn first, and `writtenInRepo` would wait
 * on that same turn forever.
 */
export async function committedWrite<T extends object>(
    write: RepoWrite<T>,
): Promise<T & Committed> {
    const { result, outcome } = await savedWrite(write.repo, write);

    return {
        ...result,
        committed: outcome.committed,
        ...(outcome.error === undefined ? {} : { commitError: outcome.error }),
        ...(outcome.pending === undefined ? {} : { commitPending: outcome.pending }),
    };
}
