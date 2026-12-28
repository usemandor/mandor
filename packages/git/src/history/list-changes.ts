import { blobNames } from './blob-names.js';
import { isNarrowed, keptBy, type ChangeFilter } from './change-filter.js';
import { changeTitle, namedFiles, type ChangeTitle } from './change-title.js';
import type { HistoryEntry } from './history-entry.js';
import { ownEmail } from './own-email.js';
import { readHistory, type HistoryCursor } from './read-history.js';
import { unsyncedChanges } from './unsynced-changes.js';

/** A change as a row of the history shows it. */
export type ChangeSummary = {
    id: string;
    title: ChangeTitle;
    author: string;
    at: string;
    unsynced: boolean;
    /** Signed with the identity this machine signs with. */
    mine: boolean;
};

export type ChangeList = {
    changes: ChangeSummary[];
    next: HistoryCursor | null;
    /** How many changes have not been synced; null for a repo that syncs with no origin. */
    pending: number | null;
};

export type ChangeListAsk = ChangeFilter & {
    from?: HistoryCursor | undefined;
    limit: number;
};

/** What makes each of `entries` its row: their names are read for all of them at once. */
export async function rowsFor(
    root: string,
    entries: readonly HistoryEntry[],
    unsynced: ReadonlySet<string> | null,
): Promise<(entry: HistoryEntry) => ChangeSummary> {
    const [names, email] = await Promise.all([
        blobNames(root, entries.flatMap(namedFiles)),
        ownEmail(root),
    ]);

    return (entry) => ({
        id: entry.id,
        title: changeTitle(entry, names),
        author: entry.author,
        at: entry.at,
        unsynced: unsynced?.has(entry.id) ?? false,
        mine: entry.email === email,
    });
}

/** One page of the history of a repo, newest first, with what each change did. */
export async function listChanges(root: string, ask: ChangeListAsk): Promise<ChangeList> {
    const { from, limit } = ask;
    const [{ entries, next }, unsynced] = await Promise.all([
        readHistory(root, { from, limit, keeps: keptBy(root, ask), sparse: isNarrowed(ask) }),
        unsyncedChanges(root),
    ]);

    const rowOf = await rowsFor(root, entries, unsynced);

    return {
        changes: entries.map(rowOf),
        next,
        pending: unsynced?.size ?? null,
    };
}
