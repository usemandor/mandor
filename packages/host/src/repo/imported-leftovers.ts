import type { RepoChange } from '@mandor/git';
import { readFolderSettings } from '@mandor/store-fs';

/** The file of a collection: what tells an import left it, and what it was called. */
const COLLECTION_FILE = /^workspaces\/([^/]+)\/collections\/([^/]+)\/collection\.yaml$/;

export type LeftoverGroup = { paths: string[]; change: RepoChange };

/**
 * What no commit holds of each collection an import brought and whose own file is among it: one
 * commit for each, as the import would have made, with the listing of its workspace in the first
 * one. The rest is left as it came.
 */
export async function importedGroups(
    root: string,
    paths: readonly string[],
): Promise<{ groups: LeftoverGroup[]; rest: string[] }> {
    const left = new Set(paths);
    const groups: LeftoverGroup[] = [];

    for (const path of paths) {
        const [, workspaceId, folder] = COLLECTION_FILE.exec(path) ?? [];

        if (workspaceId === undefined || folder === undefined) {
            continue;
        }

        const { importOrigin, name } = await readFolderSettings(root, workspaceId, folder);

        if (importOrigin === undefined) {
            continue;
        }

        const under = `workspaces/${workspaceId}/collections/${folder}/`;
        const listing = `workspaces/${workspaceId}/collections/collections.yaml`;
        const own = [...left].filter((each) => each.startsWith(under) || each === listing);

        for (const each of own) {
            left.delete(each);
        }

        groups.push({ paths: own, change: { kind: 'import-document', name } });
    }

    return { groups, rest: [...left] };
}
