import { type DocNode, newId } from '@mandor/schema';

import { makeDocFolder } from '../doc/create-doc-folder.js';

type DocFolder = Extract<DocNode, { kind: 'folder' }>;

/**
 * Goes down the folders named, outermost first, taking the one of each title and making the ones
 * that lack, which `nodes` then holds. Answers its path; the top for no title. The order of the
 * level is left for when all the import adds is there.
 */
export async function ensureDocFolders(
    root: string,
    workspaceId: string,
    nodes: DocNode[],
    titles: readonly string[],
): Promise<string> {
    let level = nodes;
    let path = '';

    for (const title of titles) {
        let folder = level.find(
            (node): node is DocFolder => node.kind === 'folder' && node.title === title,
        );

        if (folder === undefined) {
            const named = { id: newId(), name: title };
            const made = await makeDocFolder(root, workspaceId, path, named);

            folder = { kind: 'folder', path: made, title, children: [] };
            level.push(folder);
        }

        path = folder.path;
        level = folder.children;
    }

    return path;
}
