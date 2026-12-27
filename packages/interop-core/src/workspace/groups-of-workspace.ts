import type { InteropGroup } from '../ir/interop-document.js';
import type { RequestSecurity } from './operation-of-request.js';
import { defaultSecurityOf } from './security-of-auth.js';
import { collectionsWithItems } from './tag-paths.js';
import { foldersOfWorkspace, walkedFolders } from './walked-folders.js';
import type {
    WorkspaceCollectionSource,
    WorkspaceData,
    WorkspaceFolderNode,
} from './workspace-data.js';

/**
 * The folders as the document's own tree. The document joins every collection, and a path says
 * one group. The first level is already apart; below it, the first collection to name a path keeps
 * it. After them, one for each collection with requests of its own, which are tagged with its name.
 * By collection, each one with requests is the group its folders hang from.
 */
export function groupsOfWorkspace(
    workspace: WorkspaceData,
    nameOf: RequestSecurity['nameOf'],
    byCollection = false,
): InteropGroup[] {
    const { collections, description } = workspace;

    if (byCollection) {
        return collectionsWithItems(collections).flatMap((collection) => [
            ...collectionGroups([collection], description, nameOf),
            ...walkedFolders(collection.folders, collection.settings.auth).map(({ folder, path }) =>
                groupOf(folder, [collection.name, ...path], nameOf),
            ),
        ]);
    }

    const groups = new Map<string, InteropGroup>();

    for (const { folder, path } of foldersOfWorkspace(workspace)) {
        const key = JSON.stringify(path);

        if (!groups.has(key)) {
            groups.set(key, groupOf(folder, path, nameOf));
        }
    }

    const withOwn = collections.filter(({ items }) => items.length > 0);

    return [...groups.values(), ...collectionGroups(withOwn, description, nameOf)];
}

/**
 * Where what a collection says of itself is read, so it is not lost. Two of one name are one tag
 * and say both; what the document already says as its own description is not said twice.
 */
function collectionGroups(
    tagged: readonly WorkspaceCollectionSource[],
    document: string | undefined,
    nameOf: RequestSecurity['nameOf'],
): InteropGroup[] {
    return [...Map.groupBy(tagged, ({ name }) => name)].map(([name, same]) => {
        const said = new Set(same.map(({ settings }) => settings.description ?? ''));

        said.delete('');
        said.delete(document ?? '');

        const settings = {
            variables: [],
            headers: [],
            description: said.size === 0 ? undefined : [...said].join('\n\n'),
        };

        return groupOf({ name, settings, folders: [], items: [] }, [name], nameOf);
    });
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
