import type { DocNode } from '@mandor/schema';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { type DocPlaceFound, docIdOf, findDoc, isDocId } from './doc-node-id.js';
import type { McpContext } from './mcp-context.js';

/** The path of the folder a place is, empty for the top; a doc holds nothing. */
export function folderPathOf({ node, id }: DocPlaceFound): string {
    if (node?.kind === 'doc') {
        throw new Error(`"${id}" is a doc, not a folder of the docs.`);
    }

    return node?.path ?? '';
}

/** The folder of this workspace a write lands in: by its id, or the workspace id for the top. */
export async function docFolderOf(
    context: McpContext,
    { workspace }: FoundWorkspace,
    written: string,
): Promise<string> {
    const top = docIdOf(workspace.id, '');

    if (written === workspace.id) {
        return '';
    }

    if (!isDocId(written)) {
        throw new Error(
            `Docs and their folders go into a folder of docs: pass its id, or ${top} for the top.`,
        );
    }

    const place = await findDoc(context, written);

    if (place.found.workspace.id !== workspace.id) {
        throw new Error('A doc moves inside its workspace.');
    }

    return folderPathOf(place);
}

/** What a folder of the tree holds, as it reads; the empty path is the top. */
export function levelOf(tree: readonly DocNode[], folder: string): DocNode[] {
    if (folder === '') {
        return [...tree];
    }

    return tree.flatMap((node) => {
        if (node.kind === 'doc') {
            return [];
        }

        if (node.path === folder) {
            return node.children;
        }

        return folder.startsWith(`${node.path}/`) ? levelOf(node.children, folder) : [];
    });
}
