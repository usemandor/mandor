import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { findLine, lineIdOf, lineIdWritten, type LinePlaceFound } from './line-id.js';
import type { McpContext } from './mcp-context.js';
import { type LineTree, lineTreeOf, type TreeLine } from './tree-lines.js';

/** The path of the folder a place is, empty for the top; a leaf holds nothing. */
export function folderPathOf({ lines, node, id }: LinePlaceFound): string {
    if (node !== null && node.kind !== 'folder') {
        throw new Error(`"${id}" is a ${lines.leaf}, not a folder of the ${lines.leaf}s.`);
    }

    return node?.path ?? '';
}

/** The folder of this workspace a write lands in: by its id or address, or its top. */
export async function lineFolderOf(
    context: McpContext,
    lines: LineTree,
    { workspace }: FoundWorkspace,
    written: string,
): Promise<string> {
    const top = lineIdOf(lines, workspace.id, '');

    if (written === workspace.id || written === workspace.name) {
        return '';
    }

    const id = await lineIdWritten(context, written);

    if (lineTreeOf(id) !== lines) {
        throw new Error(
            `A folder of ${lines.leaf}s is where ${lines.leaf}s and their folders go: pass its id, or ${top} for the top.`,
        );
    }

    const place = await findLine(context, id);

    if (place.found.workspace.id !== workspace.id) {
        throw new Error(`A ${lines.leaf} moves inside its workspace.`);
    }

    return folderPathOf(place);
}

/** What a folder of the tree holds, as it reads; the empty path is the top. */
export function levelOf(tree: readonly TreeLine[], folder: string): TreeLine[] {
    if (folder === '') {
        return [...tree];
    }

    return tree.flatMap((node) => {
        if (node.kind !== 'folder') {
            return [];
        }

        if (node.path === folder) {
            return node.children;
        }

        return folder.startsWith(`${node.path}/`) ? levelOf(node.children, folder) : [];
    });
}
