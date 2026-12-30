import type { HistoryListRequest } from '@mandor/ipc';
import { historySummaryOf, type HistorySummary } from '@mandor/schema';
import { historyFileNames, shapeHistoryFiles } from '@mandor/store-fs';

/**
 * How many sends one answer of the list carries. A row costs opening its file, and thousands of
 * them took over a second before anything showed.
 */
export const LIST_PART = 200;

export type HistoryPart = { entries: HistorySummary[]; next?: string };

/** The newest rows of a workspace past `after`, and where the older ones start if any are left. */
export async function historyPart(
    root: string,
    { after, itemPath, workspaceId }: HistoryListRequest,
): Promise<HistoryPart> {
    const names = await historyFileNames(root, workspaceId);
    const rest = after === undefined ? names : names.filter((name) => name < after);
    const part = rest.slice(0, LIST_PART);
    const rows = await shapeHistoryFiles(root, workspaceId, part, historySummaryOf);
    const entries = itemPath === undefined ? rows : rows.filter((row) => row.itemPath === itemPath);
    const last = part.at(-1);

    return rest.length > part.length && last !== undefined ? { entries, next: last } : { entries };
}
