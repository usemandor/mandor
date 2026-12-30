import type { ConcreteAuth } from '@mandor/schema';

import { concreteAuthOf } from '../export/concrete-auth-of.js';
import type { WorkspaceData, WorkspaceFolderNode } from './workspace-data.js';

/** A message goes by its connection: a collection of them has no auth of its own to take. */
function holdsMessages({ items, folders }: WorkspaceFolderNode): boolean {
    return items.some(({ kind }) => kind === 'message') || folders.some(holdsMessages);
}

function lacksAuth(collection: WorkspaceFolderNode): boolean {
    return collection.settings.auth === undefined && !holdsMessages(collection);
}

/**
 * The workspace with its auth said by whoever inherits it, each collection and connection, and
 * no longer above them: what a collection leaves with when the workspace stays behind.
 */
export function withAuthMovedDown(data: WorkspaceData): WorkspaceData {
    const { auth, ...workspace } = data;
    const [only, ...others] = data.collections;

    if (auth === undefined) {
        return data;
    }

    const takes = (collection: WorkspaceFolderNode): WorkspaceFolderNode =>
        lacksAuth(collection)
            ? { ...collection, settings: { ...collection.settings, auth } }
            : collection;
    const inherited = only !== undefined && lacksAuth(only) && others.length === 0;

    return {
        ...workspace,
        ...(inherited ? { authMovedDown: true } : {}),
        collections: data.collections.map(takes),
        connections: data.connections.map((connection) => ({
            ...connection,
            auth: concreteAuthOf(connection.auth) ?? auth,
        })),
    };
}

/** What a document asks of everything: the auth of the workspace, or the collection's that took it. */
export function documentAuthOf({
    auth,
    authMovedDown,
    collections,
}: WorkspaceData): ConcreteAuth | undefined {
    return authMovedDown === true ? collections[0]?.settings.auth : auth;
}
