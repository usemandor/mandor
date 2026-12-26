import type { InteropGroup } from '../ir/interop-document.js';
import type { RequestSecurity } from './operation-of-request.js';
import { defaultSecurityOf } from './security-of-auth.js';
import { foldersOfWorkspace } from './walked-folders.js';
import type { WorkspaceData, WorkspaceFolderNode } from './workspace-data.js';

/**
 * The folders as the document's own tree. The document joins every collection, and a path says
 * one group. The first level is already apart; below it, the first collection to name a path keeps
 * it. After them, one for each collection with requests of its own, which are tagged with its name.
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

    return [...groups.values(), ...collectionGroups(workspace, nameOf)];
}

/**
 * Where what a collection says of itself is read, so it is not lost. Two of one name are one tag
 * and say both; what the document already says as its own description is not said twice.
 */
function collectionGroups(
    { collections, description: document }: WorkspaceData,
    nameOf: RequestSecurity['nameOf'],
): InteropGroup[] {
    const tagged = collections.filter(({ items }) => items.length > 0);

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
