import type { HistoryDeleteRequest } from '@mandor/ipc';
import {
    historyFileId,
    historyFileNames,
    historySpelling,
    removeHistoryFiles,
    shapeHistoryFiles,
    storedRefsOf,
} from '@mandor/store-fs';

import { removeUnheldBodies } from '../request/body-holds.js';
import { historyElsewhere } from './history-elsewhere.js';

/** The files a request names, told by their names alone: one that cannot be read has its id too. */
function namedBy(names: readonly string[], request: HistoryDeleteRequest): readonly string[] {
    if ('all' in request) {
        return names;
    }

    const ids = new Set(request.ids);

    return names.filter((name) => ids.has(historyFileId(name)));
}

/**
 * Deletes the sends a request names, or every one of the workspace, whether their files can be
 * read or not: what one spells was kept here all the same. A body is removed only when a send that
 * goes names it, none that stays does, in this workspace or in any other of the origin, whose
 * bodies share the store, and no send in flight holds it.
 */
export async function deleteHistory(root: string, request: HistoryDeleteRequest): Promise<void> {
    const { workspaceId } = request;
    const names = namedBy(await historyFileNames(root, workspaceId), request);
    const named = await shapeHistoryFiles(root, workspaceId, names, storedRefsOf);
    const refs = [...new Set(named.flat())];

    await removeHistoryFiles(root, workspaceId, names);

    const staying = [
        ...(await historySpelling(root, workspaceId, refs)),
        ...(await historyElsewhere(root, workspaceId, refs)),
    ];
    const held = new Set(staying.flatMap(storedRefsOf));

    await removeUnheldBodies(
        root,
        refs.filter((ref) => !held.has(ref)),
    );
}

/** Before a workspace goes: its sends go, and the bodies no other workspace of the origin names. */
export function forgetWorkspaceHistory(root: string, workspaceId: string): Promise<void> {
    return deleteHistory(root, { workspaceId, all: true });
}
