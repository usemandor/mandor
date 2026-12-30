import { type ConcreteAuth, isSentOverHttp } from '@mandor/schema';

import { commonSecurity } from '../ir/common-security.js';
import { ownAuthOf, schemesOf } from './security-of-auth.js';
import type { UnkeptLevels } from './unkept-parts.js';
import { walkedFolders } from './walked-folders.js';
import type { WorkspaceData, WorkspaceFolderNode } from './workspace-data.js';

/** What each request of a collection asks for: its own auth, else the closest one above it. */
function authsOf(
    collection: WorkspaceFolderNode,
    above: ConcreteAuth | undefined,
): (ConcreteAuth | undefined)[] {
    const top = collection.settings.auth ?? above;
    const held = [
        { items: collection.items, auth: top },
        ...walkedFolders(collection.folders, top).map(({ folder, auth }) => ({
            items: folder.items,
            auth,
        })),
    ];

    return held.flatMap(({ items, auth }) =>
        items.filter(({ kind }) => isSentOverHttp(kind)).map((item) => ownAuthOf(item) ?? auth),
    );
}

/** Whether a document of these requests says their auth once, for all of them. */
function isSaidOnce({ collections, auth }: WorkspaceData): boolean {
    const auths = collections.flatMap((collection) => authsOf(collection, auth));
    const { nameOf } = schemesOf(auths.flatMap((each) => each ?? []));
    const asked = auths.map((each) => {
        const name = each === undefined ? null : nameOf(each);

        return name === null ? [] : [name];
    });

    return commonSecurity(asked) !== undefined;
}

/**
 * What a format says of the auth of a level when its document writes it once, for all of them,
 * and not in each operation. The auth a collection took from the workspace is at the top of the
 * document however many of its requests ask for another.
 */
export function withAuthOnce(data: WorkspaceData, unkept: UnkeptLevels): UnkeptLevels {
    const { authOnce: auth, collection, folder } = unkept;
    const common = isSaidOnce(data);

    if (auth === undefined || (!common && data.authMovedDown !== true)) {
        return unkept;
    }

    return {
        ...unkept,
        collection: { ...collection, auth },
        folder: common ? { ...folder, auth } : folder,
    };
}
