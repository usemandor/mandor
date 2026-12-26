import {
    type CollectionItem,
    type ConcreteAuth,
    type Connection,
    isSentOverHttp,
} from '@mandor/schema';

import { concreteAuthOf } from '../export/concrete-auth-of.js';
import { ownAuthOf } from './security-of-auth.js';
import { foldersOfWorkspace } from './walked-folders.js';
import type { WorkspaceData } from './workspace-data.js';

/** The auth a connection dials with: its own or, inheriting, the one of its workspace. */
export function connectionAuthOf(
    connection: Connection,
    workspace: Pick<WorkspaceData, 'auth'>,
): ConcreteAuth | undefined {
    return concreteAuthOf(connection.auth) ?? workspace.auth;
}

/**
 * The auths a document of the workspace names a scheme for, in the order a name is claimed: what
 * the requests inherit (the workspace, each collection, the folders, each request) and what each
 * connection dials with. A workspace that sends no request says nothing of its levels.
 */
export function authsOfWorkspace(
    workspace: WorkspaceData,
    items: readonly CollectionItem[],
): ConcreteAuth[] {
    const requests = items.filter((item) => isSentOverHttp(item.kind));
    const levels =
        requests.length === 0
            ? []
            : [
                  workspace.auth,
                  ...workspace.collections.map(({ settings }) => settings.auth),
                  ...foldersOfWorkspace(workspace).map(({ folder }) => folder.settings.auth),
                  ...requests.map(ownAuthOf),
              ];
    const dialed = workspace.connections.map((each) => connectionAuthOf(each, workspace));

    return [...levels, ...dialed].flatMap((auth) => concreteAuthOf(auth) ?? []);
}
