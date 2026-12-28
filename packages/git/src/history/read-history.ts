import { headCommit } from '../repo/head-commit.js';
import type { HistoryEntry } from './history-entry.js';
import { logHistory } from './log-history.js';

/** How many changes are read at a time while a filter looks for the ones it keeps. */
const CHUNK = 1_000;

/** Where the next page starts: the newest change the first page saw and how far it got. */
export type HistoryCursor = { head: string; skip: number };

export type HistoryPage = { entries: HistoryEntry[]; next: HistoryCursor | null };

export type HistoryAsk = {
    from?: HistoryCursor | undefined;
    limit: number;
    /** Says which of the changes read go to the page; without it, all of them. */
    keeps?: ((entries: readonly HistoryEntry[]) => Promise<HistoryEntry[]>) | undefined;
    /** Whether it keeps few of them, so they are worth reading in larger stretches. */
    sparse?: boolean | undefined;
};

/** Moves into `page` what of `read` passes, until it is full; answers how many were looked at. */
function take(
    page: HistoryEntry[],
    read: readonly HistoryEntry[],
    passed: ReadonlySet<HistoryEntry>,
    limit: number,
): number {
    let seen = 0;

    for (const entry of read) {
        if (page.length >= limit) {
            break;
        }

        seen += 1;

        if (passed.has(entry)) {
            page.push(entry);
        }
    }

    return seen;
}

/** Where a page starts: at the cursor, or at the newest change; null with no changes yet. */
async function startOf(
    root: string,
    from: HistoryCursor | undefined,
): Promise<HistoryCursor | null> {
    const head = from?.head ?? (await headCommit(root));

    return head === null ? null : { head, skip: from?.skip ?? 0 };
}

/** The next `size` changes from where the page is, and which of them it keeps. */
async function readWindow(
    root: string,
    ask: HistoryAsk,
    at: HistoryCursor,
    size: number,
): Promise<{ read: HistoryEntry[]; passed: ReadonlySet<HistoryEntry> }> {
    const window = [`--max-count=${String(size)}`, `--skip=${String(at.skip)}`, at.head];
    const read = await logHistory(root, window);

    return { read, passed: new Set(ask.keeps === undefined ? read : await ask.keeps(read)) };
}

/**
 * One page of the history of a repo, newest first. Only the changes of the page are ever held:
 * the rest stay in git. The cursor names the change the first page started at, so what is saved
 * while the person reads does not shift the pages under them.
 */
export async function readHistory(root: string, ask: HistoryAsk): Promise<HistoryPage> {
    const start = await startOf(root, ask.from);
    const size = ask.sparse === true ? CHUNK : ask.limit;
    const entries: HistoryEntry[] = [];

    if (start === null) {
        return { entries, next: null };
    }

    const at = { ...start };

    while (entries.length < ask.limit) {
        const { read, passed } = await readWindow(root, ask, at, size);
        const seen = take(entries, read, passed, ask.limit);

        at.skip += seen;

        if (read.length < size && seen === read.length) {
            return { entries, next: null };
        }
    }

    return { entries, next: at };
}
