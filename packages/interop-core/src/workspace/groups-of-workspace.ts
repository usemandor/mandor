import type { InteropGroup } from '../ir/interop-document.js';
import type { RequestSecurity } from './operation-of-request.js';
import { defaultSecurityOf } from './security-of-auth.js';
import { foldersOfWorkspace } from './walked-folders.js';
import type { WorkspaceData, WorkspaceFolderNode } from './workspace-data.js';

/**
 * The folders as the document's own tree. The document joins every collection, and a path says
 * one group. The first level is already apart; below it, the first collection to name a path keeps it.
 */
export function groupsOfWorkspace(
    workspace: WorkspaceData,
    nameOf: RequestSecurity['nameOf'],
): InteropGroup[] {
    const groups = new Map<string, InteropGroup>();

    for (const { folder, path } of foldersOfWorkspace(workspace)) {
        const key = JSON.stringify(path);

        if (!groups.has(key)) {
            groups.set(key, groupOf(folder, path, nameOf));
        }
    }

    return [...groups.values()];
}

function groupOf(
    folder: WorkspaceFolderNode,
    path: readonly string[],
    nameOf: RequestSecurity['nameOf'],
): InteropGroup {
    const { description, auth } = folder.settings;

    return {
        path: [...path],
        ...(description === undefined ? {} : { description }),
        security: auth === undefined ? null : defaultSecurityOf(auth, nameOf),
        scripts: [],
        extras: {},
    };
}
